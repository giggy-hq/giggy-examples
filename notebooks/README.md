# Giggy Colab Notebooks

Interactive Google Colab notebooks demonstrating Giggy Text to Speech (TTS), Speech to Text (STT), PDF narration, and public Voice AI pricing and intelligibility benchmarks.

| Notebook | Description | Launch |
| --- | --- | --- |
| `01-giggy-tts-quickstart.ipynb` | Install `giggy`, configure `GIGGY_API_KEY`, list voices, generate Batch MP3 via SDK and raw `requests` (`allow_redirects=False`), and play audio inline. | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/giggy-hq/giggy-examples/blob/main/notebooks/01-giggy-tts-quickstart.ipynb) |
| `02-giggy-stt-and-pdf-to-audio.ipynb` | Convert audio to PCM16 mono 16 kHz WAV with `ffmpeg`, inspect with `ffprobe`, transcribe with `mode="batch"`, extract PDF text with `pypdf`, and narrate an excerpt via Batch TTS. | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/giggy-hq/giggy-examples/blob/main/notebooks/02-giggy-stt-and-pdf-to-audio.ipynb) |
| `03-voice-ai-benchmarks-analysis.ipynb` | Load `tts_pricing.csv`, `stt_pricing.csv`, and `tts_intelligibility_wer_cer.csv` from local path or GitHub raw URL, inspect summary tables, and plot pricing and WER/CER charts with `matplotlib`. | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/giggy-hq/giggy-examples/blob/main/notebooks/03-voice-ai-benchmarks-analysis.ipynb) |

## API key setup in Colab

1. Create an API key at [giggy.ai/app/speech-api](https://giggy.ai/app/speech-api).
2. In Colab, open the **Secrets** panel (key icon in the left sidebar).
3. Add a secret named `GIGGY_API_KEY` with your key and enable notebook access.
4. Notebooks 01 and 02 also fall back to the `GIGGY_API_KEY` environment variable or a masked `getpass` prompt if Colab Secrets is unavailable.

Never commit your API key or expose `GIGGY_API_KEY` in client-side code.
