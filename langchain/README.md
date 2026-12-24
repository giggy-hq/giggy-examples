# Giggy document loader for LangChain

Transcribe a WAV recording into a LangChain `Document` with `GiggyDocumentLoader`. Giggy maintains this integration, which uses the existing Python SDK in queued Batch mode, the lowest-cost mode. It uses credits.

## Install

Use Python 3.10 or later and Git. Install from this public source repository:

```bash
python -m pip install "git+https://github.com/giggy-ai/giggy-examples.git#subdirectory=langchain"
```

## Transcribe a recording

Create an API key through the [Giggy speech API documentation](https://giggy.ai/docs/speech-api). Set `GIGGY_API_KEY` in your server environment. Prepare a PCM16 mono 16 kHz WAV file named `recording.wav`, from 0.5 seconds through 12 hours.

```python
import os
from giggy import Giggy
from langchain_giggy import GiggyDocumentLoader

client = Giggy(api_key=os.environ["GIGGY_API_KEY"])
try:
    loader = GiggyDocumentLoader("recording.wav", client=client)
    documents = loader.load()
    print(documents[0].page_content)
finally:
    client.close()
```

`documents` contains one LangChain document. Pass it to your existing document splitter or retrieval pipeline. Storage and model providers have their own costs.

## Input and execution

- Input is a local supported WAV file. The loader validates its format, duration and declared audio data before submission.
- Each loader iteration submits once in explicit `batch` mode. Calling `load()` again starts another transcription.
- The SDK polls the admitted generation and retrieves its transcript after durable completion. API errors and terminal failures propagate.
- `timeout` defaults to 1800 seconds; raise it for long recordings. `poll_interval` defaults to 2.5 seconds. Both must be finite and positive. An optional `language` passes to the SDK.
- The document preserves the exact transcript text, including empty text. Its metadata is empty; credentials, signed result URLs and local paths are omitted.

## Async and live input

`await loader.aload()` and `loader.alazy_load()` use LangChain's inherited executor wrappers around the same recording operation. They do not provide native async network transport. Cancelling an awaiting task does not guarantee that the executor operation or admitted remote generation stops. The SDK deadline remains in effect.

This loader handles recordings. For live microphone PCM and WebSocket STT, use [Giggy's existing SDK contract](https://giggy.ai/docs/speech-api#api-stt-streaming).

## Privacy

Keep the client and API key on the server. The loader sends your recording to Giggy for transcription. It does not log audio or transcript content or enable tracing. Review your application's LangChain/LangSmith tracing and callbacks before processing sensitive recordings.

## Offline verification

From this directory:

```bash
python -m pip install -e . pytest pytest-socket build twine==6.2.0
python -m pytest
python -m build
python -m twine check dist/*
```

Tests use synthetic audio, mock transport and blocked sockets. They do not use an API key or run real inference. The README example is executed against the real SDK with transport mocked at its connection boundary.

Source: [giggy-examples/langchain](https://github.com/giggy-ai/giggy-examples/tree/main/langchain). The package is a community integration; LangChain catalog acceptance is separate from package publication.
