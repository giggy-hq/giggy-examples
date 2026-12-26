"""Minimal Giggy Batch TTS starter for Replit or local Python 3.10+."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import requests

API_BASE = "https://api.giggy.ai/v1"
DEFAULT_VOICE_ID = "8e5194af-975b-59e0-896c-a1051df8a437"  # Linda Cooper, US female
OUTPUT_FILE = Path("welcome.mp3")


def synthesize_batch(text: str, voice_id: str, api_key: str, output_path: Path) -> Path:
    """Call POST /v1/text-to-speech in batch mode without forwarding xi-api-key."""
    response = requests.post(
        f"{API_BASE}/text-to-speech",
        headers={
            "xi-api-key": api_key,
            "Content-Type": "application/json",
        },
        json={
            "text": text,
            "voice_id": voice_id,
            "mode": "batch",
        },
        allow_redirects=False,
        timeout=120,
    )

    if response.status_code == 303:
        signed_url = response.headers.get("Location")
        if not signed_url:
            raise RuntimeError("Received 303 See Other without a Location header.")
        audio_response = requests.get(signed_url, timeout=120)
        audio_response.raise_for_status()
        audio_bytes = audio_response.content
    elif response.ok:
        audio_bytes = response.content
    else:
        raise RuntimeError(f"Giggy TTS failed ({response.status_code}): {response.text}")

    output_path.write_bytes(audio_bytes)
    return output_path


def main() -> None:
    api_key = os.environ.get("GIGGY_API_KEY", "").strip()
    if not api_key:
        print("Set GIGGY_API_KEY before running this script.", file=sys.stderr)
        sys.exit(1)

    voice_id = os.environ.get("GIGGY_VOICE_ID", DEFAULT_VOICE_ID).strip() or DEFAULT_VOICE_ID
    text = os.environ.get(
        "GIGGY_TEXT",
        "Welcome to Giggy. This MP3 was generated in batch mode.",
    )

    output_path = synthesize_batch(text, voice_id, api_key, OUTPUT_FILE)
    print(f"Saved {output_path.stat().st_size:,} bytes to {output_path}")


if __name__ == "__main__":
    main()
