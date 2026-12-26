# Giggy Python TTS Starter

Minimal Replit and local starter that generates an MP3 using `POST https://api.giggy.ai/v1/text-to-speech` in `batch` mode ($0.60 per 1M characters on Studio/Scale, 25-credit minimum per request).

It sets `allow_redirects=False` so `xi-api-key` is never forwarded to the signed MP3 storage URL returned in the `303 See Other` `Location` header.

## Setup

1. Create an API key at [giggy.ai/app/speech-api](https://giggy.ai/app/speech-api).
2. On Replit, add `GIGGY_API_KEY` under **Secrets**. Locally, export it in your shell.
3. Optional: set `GIGGY_VOICE_ID` (defaults to `8e5194af-975b-59e0-896c-a1051df8a437`, Linda Cooper, US female) or `GIGGY_TEXT`.

## Run locally

```bash
python3 -m pip install -r requirements.txt
export GIGGY_API_KEY="YOUR_GIGGY_API_KEY"
python3 main.py
```

On PowerShell:

```powershell
python -m pip install -r requirements.txt
$env:GIGGY_API_KEY = "YOUR_GIGGY_API_KEY"
python main.py
```

Output is written to `welcome.mp3`.

## Starter English voice UUIDs

- `8e5194af-975b-59e0-896c-a1051df8a437`: Linda Cooper, US female
- `fc0f1cdf-489e-51f8-a4ea-be759b44b1f9`: Aaron Warren, US male
- `6363ada1-947e-5051-b09c-995decc0c326`: Gemma Rollinson, British female
- `9341281d-e151-4966-bda7-72cde05fc5a7`: Dan Willis, British male

List more voices with `GET https://api.giggy.ai/v1/voices?language=Spanish`.

API docs: [giggy.ai/docs/speech-api](https://giggy.ai/docs/speech-api)
