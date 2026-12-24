"""Offline contract tests; sockets are disabled by pytest configuration."""
import asyncio
import io
import json
import struct
import wave
from pathlib import Path
from unittest.mock import Mock

import pytest
import pytest_socket
from giggy import Giggy, GiggyAPIError
from langchain_core.document_loaders import BaseLoader
from langchain_giggy import GiggyDocumentLoader


@pytest.fixture
def audio(tmp_path):
    path = tmp_path / "recording.wav"
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(16000)
        out.writeframes(b"\0" * 16000)
    return path


@pytest.fixture
def client():
    value = Mock(spec=Giggy)
    value.transcriptions = Mock()
    value.transcriptions.transcribe.return_value = {"text": "Exact transcript. \n", "url": "https://fixture.invalid/private", "api_key": "fixture-only"}
    return value


@pytest.mark.parametrize("method", ["lazy_load", "load", "alazy_load", "aload"])
def test_real_langchain_interfaces(audio, client, method):
    loader = GiggyDocumentLoader(audio, client=client, language="en", timeout=15, poll_interval=0.1)
    async def collect():
        if method == "aload":
            return await loader.aload()
        return [doc async for doc in loader.alazy_load()]
    if method.startswith("a"):
        # Windows event-loop construction needs a local wakeup socket pair.
        # Permit only construction, then block all new sockets before SDK work.
        pytest_socket.enable_socket()
        try:
            loop = asyncio.new_event_loop()
        finally:
            pytest_socket.disable_socket()
        try:
            docs = loop.run_until_complete(collect())
            loop.run_until_complete(loop.shutdown_asyncgens())
            loop.run_until_complete(loop.shutdown_default_executor())
        finally:
            loop.close()
    else:
        docs = list(getattr(loader, method)())
    assert len(docs) == 1
    assert docs[0].page_content == "Exact transcript. \n"
    assert docs[0].metadata == {}
    assert docs[0].id is None
    client.transcriptions.transcribe.assert_called_once_with(audio, mode="batch", language="en", timeout=15, poll_interval=0.1)
    assert GiggyDocumentLoader.alazy_load is BaseLoader.alazy_load


def test_lazy_no_submission_before_iteration(audio, client):
    iterator = GiggyDocumentLoader(audio, client=client).lazy_load()
    client.transcriptions.transcribe.assert_not_called()
    assert next(iterator).page_content
    with pytest.raises(StopIteration):
        next(iterator)
    client.transcriptions.transcribe.assert_called_once()


@pytest.mark.parametrize("artifact", [{"text": ""}, {"text": " \n"}])
def test_empty_or_whitespace_text_preserved(audio, client, artifact):
    client.transcriptions.transcribe.return_value = artifact
    assert GiggyDocumentLoader(audio, client=client).load()[0].page_content == artifact["text"]


@pytest.mark.parametrize("artifact", [None, [], {}, {"text": None}, {"text": 12}])
def test_invalid_artifact_fails(audio, client, artifact):
    client.transcriptions.transcribe.return_value = artifact
    with pytest.raises(ValueError, match="invalid transcript"):
        GiggyDocumentLoader(audio, client=client).load()
    client.transcriptions.transcribe.assert_called_once()


@pytest.mark.parametrize("error", [TimeoutError("fixture deadline"), RuntimeError("Transcript is no longer available"), GiggyAPIError(403, "fixture denied")])
def test_sdk_failures_propagate_without_retry(audio, client, error):
    client.transcriptions.transcribe.side_effect = error
    with pytest.raises(type(error)) as raised:
        GiggyDocumentLoader(audio, client=client).load()
    assert raised.value is error
    client.transcriptions.transcribe.assert_called_once()


@pytest.mark.parametrize("parameter", ["timeout", "poll_interval"])
@pytest.mark.parametrize("value", [0, -1, float("inf"), float("nan")])
def test_invalid_deadline_fails_before_submission(audio, client, parameter, value):
    with pytest.raises(ValueError, match="finite and positive"):
        GiggyDocumentLoader(audio, client=client, **{parameter: value})
    client.transcriptions.transcribe.assert_not_called()


@pytest.mark.parametrize("language", ["", " ", 12])
def test_invalid_language_fails(audio, client, language):
    with pytest.raises(ValueError, match="language"):
        GiggyDocumentLoader(audio, client=client, language=language)
    client.transcriptions.transcribe.assert_not_called()


def test_missing_file_fails(audio, client):
    audio.unlink()
    with pytest.raises(FileNotFoundError):
        GiggyDocumentLoader(audio, client=client).load()
    client.transcriptions.transcribe.assert_not_called()


@pytest.mark.parametrize("offset,value", [(22, 2), (24, 8000), (34, 8)])
def test_unsupported_format_rejected(audio, client, offset, value):
    data = bytearray(audio.read_bytes())
    struct.pack_into("<H" if offset != 24 else "<I", data, offset, value)
    audio.write_bytes(data)
    with pytest.raises(ValueError):
        GiggyDocumentLoader(audio, client=client).load()
    client.transcriptions.transcribe.assert_not_called()


@pytest.mark.parametrize("frames,valid", [(7999, False), (8000, True), (24000001, True), (691200000, True), (691200001, False)])
def test_duration_boundaries(audio, client, frames, valid):
    header = bytearray(audio.read_bytes()[:44])
    struct.pack_into("<I", header, 4, 36 + frames * 2)
    struct.pack_into("<I", header, 40, frames * 2)
    with audio.open("wb") as out:
        out.write(header)
        out.truncate(44 + frames * 2)
    loader = GiggyDocumentLoader(audio, client=client)
    if valid:
        assert len(loader.load()) == 1
        client.transcriptions.transcribe.assert_called_once()
    else:
        with pytest.raises(ValueError, match="12 hours"):
            loader.load()
        client.transcriptions.transcribe.assert_not_called()


@pytest.mark.parametrize("removed", [1, 10, 15000])
def test_truncated_audio_fails(audio, client, removed):
    audio.write_bytes(audio.read_bytes()[:-removed])
    with pytest.raises(ValueError, match="truncated"):
        GiggyDocumentLoader(audio, client=client).load()
    client.transcriptions.transcribe.assert_not_called()


def test_not_wav_fails(audio, client):
    audio.write_bytes(b"invalid recording")
    with pytest.raises((wave.Error, EOFError)):
        GiggyDocumentLoader(audio, client=client).load()
    client.transcriptions.transcribe.assert_not_called()


@pytest.mark.parametrize("status", ["failed", "cancelled", "admission_failed"])
def test_real_sdk_terminal_status_no_replay(audio, monkeypatch, status):
    sdk = Giggy(api_key="fixture-only")
    sdk.transcriptions.submit = Mock(return_value={"generation": {"generation_uuid": "fixture-generation", "status": "queued"}})
    sdk.transcriptions.get = Mock(return_value={"status": status})
    sdk.transcriptions.result = Mock()
    with pytest.raises(RuntimeError):
        GiggyDocumentLoader(audio, client=sdk).load()
    sdk.transcriptions.submit.assert_called_once()
    assert sdk.transcriptions.submit.call_args.kwargs["mode"] == "batch"
    sdk.transcriptions.get.assert_called_once()
    sdk.transcriptions.result.assert_not_called()
    sdk.close()


def test_no_transcript_or_secret_logging(audio, client, capsys, caplog):
    GiggyDocumentLoader(audio, client=client).load()
    output = capsys.readouterr()
    assert not output.out and not output.err and not caplog.records


def test_readme_example_uses_real_sdk_without_network(audio, monkeypatch, capsys):
    readme = (Path(__file__).parents[1] / "README.md").read_text()
    code = readme.split("```python\n", 1)[1].split("```", 1)[0]
    uuid = "00000000-0000-4000-8000-000000000001"
    calls = []
    class Response(io.BytesIO):
        def __init__(self, value, status=200):
            super().__init__(json.dumps(value).encode())
            self.status = status
    def open_request(connection, request, timeout=30):
        calls.append(request)
        url = request.full_url
        if request.get_method() == "POST":
            assert url.endswith("/audio/transcriptions?mode=batch")
            assert request.get_header("Xi-api-key") == "fixture-only"
            return Response({"generation": {"generation_uuid": uuid, "status": "queued"}}, 202)
        if "/generations/" in url:
            return Response({"generation": {"generation_uuid": uuid, "status": "completed", "result": {"url": "https://fixture.invalid/result.json"}}})
        assert url == "https://fixture.invalid/result.json"
        assert request.get_header("Xi-api-key") is None
        return Response({"text": "Verified example transcript."})
    monkeypatch.setenv("GIGGY_API_KEY", "fixture-only")
    monkeypatch.chdir(audio.parent)
    monkeypatch.setattr("giggy.client.Connection.open", open_request)
    exec(compile(code, "README.md", "exec"), {})
    assert capsys.readouterr().out == "Verified example transcript.\n"
    assert len([r for r in calls if r.get_method() == "POST"]) == 1
    assert len(calls) == 4  # SDK result() rechecks durable completion before signed artifact retrieval.
