"""Load supported WAV recordings through the existing Giggy SDK."""

from __future__ import annotations

import math
import wave
from collections.abc import Iterator
from pathlib import Path

from giggy import Giggy
from langchain_core.document_loaders import BaseLoader
from langchain_core.documents import Document


class GiggyDocumentLoader(BaseLoader):
    """Transcribe one local PCM16 mono 16 kHz WAV in queued Batch mode, which uses credits.

    The client owns authentication and transport. Each iteration submits once.
    Inherited async methods use an executor, not native async transport.
    Cancellation does not cancel an admitted remote generation.
    """

    def __init__(
        self,
        file_path: str | Path,
        *,
        client: Giggy,
        language: str | None = None,
        poll_interval: float = 2.5,
        timeout: float = 1800,
    ) -> None:
        if not math.isfinite(timeout) or timeout <= 0:
            raise ValueError("timeout must be finite and positive")
        if not math.isfinite(poll_interval) or poll_interval <= 0:
            raise ValueError("poll_interval must be finite and positive")
        if language is not None and (not isinstance(language, str) or not language.strip()):
            raise ValueError("language must be a nonblank string")
        self.file_path = Path(file_path)
        self.client = client
        self.language = language
        self.poll_interval = poll_interval
        self.timeout = timeout

    def lazy_load(self) -> Iterator[Document]:
        """Yield one document after durable completion; propagate SDK failures."""
        with wave.open(str(self.file_path), "rb") as audio:
            if (audio.getcomptype(), audio.getnchannels(), audio.getsampwidth(), audio.getframerate()) != ("NONE", 1, 2, 16000):
                raise ValueError("Audio must be PCM16 mono 16 kHz WAV")
            frames = audio.getnframes()
            if not 8000 <= frames <= 691200000:
                raise ValueError("Batch recordings must last 0.5 seconds through 12 hours")
            remaining = frames * 2
            while remaining:
                block = audio.readframes(min(remaining // 2, 524288))
                if not block or len(block) % 2:
                    raise ValueError("WAV audio data is truncated")
                remaining -= len(block)
        artifact = self.client.transcriptions.transcribe(
            self.file_path,
            mode="batch",
            language=self.language,
            poll_interval=self.poll_interval,
            timeout=self.timeout,
        )
        if not isinstance(artifact, dict) or not isinstance(artifact.get("text"), str):
            raise ValueError("Giggy returned an invalid transcript")
        yield Document(page_content=artifact["text"])
