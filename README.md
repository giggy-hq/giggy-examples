# Giggy speech API examples
[![Examples CI](https://github.com/giggy-hq/giggy-examples/actions/workflows/ci.yml/badge.svg)](https://github.com/giggy-hq/giggy-examples/actions/workflows/ci.yml)

Runnable Python and JavaScript examples for Giggy speech-to-text and text-to-speech APIs, with recording transcription, uploaded-WAV transcript Streaming, short live PCM sessions, and TTS integrations for LiveKit, Pipecat, Vapi, MCP and OpenAI-compatible clients.

Choose [recording transcription](#first-recorded-transcript), [uploaded-WAV provisional text](#stt-recipes-using-the-current-transcript-contract), or [framework STT guidance](#stt-in-voice-agent-frameworks). Full live microphone and PCM replay examples are linked from the SDK READMEs. The [Pipecat adapter](https://github.com/giggy-hq/pipecat-giggy#speech-to-text) supplies live STT; existing LiveKit and Vapi examples here cover TTS. Compatibility does not establish a native provider listing.

This repository contains small, runnable Giggy TTS examples for:

- Node.js
- Python
- Streaming text-to-speech
- OpenAI-compatible clients
- LiveKit
- Pipecat
- Vapi
- Model Context Protocol (MCP)

For speech-to-text, use the published [Python SDK 0.2.1](https://pypi.org/project/giggy/0.2.1/) or [Node.js/TypeScript SDK 0.2.1](https://www.npmjs.com/package/@giggy-ai/sdk). See the [STT developer path](https://giggy.ai/docs/speech-api#api-stt-developer-path) for the recording and live input contracts.

## Choose your workflow

| Task | Start here | Requirements and scope |
| --- | --- | --- |
| Transcribe a WAV in Python | [Recording walkthrough](python/basic-tts/README.md#transcribe-a-recording) | Python 3.10+, giggy 0.2.0; final transcript text. |
| Transcribe a WAV in Node.js | [Recording walkthrough](node/basic-tts/README.md#transcribe-a-recording) | Node.js 22+, SDK 0.2.0; final transcript text. |
| Stream generated speech | [Node TTS walkthrough](node/streaming-tts/README.md) | Follow the example's setup and paid Streaming limits. |
| Integrate live STT into Pipecat | [Giggy Pipecat adapter](https://github.com/giggy-hq/pipecat-giggy#speech-to-text) | Python 3.11+, adapter 0.3.3, Pipecat 1.12.0; application-owned transport/VAD. |
| Generate a voiceover in n8n | [Existing workflow](https://github.com/giggy-hq/n8n-nodes-giggy#example-workflow) | Self-hosted n8n; TTS and voice discovery, not STT. Cloud verification is separate. |
| Give a coding assistant speech tools | [MCP and skill setup](https://github.com/giggy-hq/giggy-mcp#install-for-ai-coding-agents) | User-supplied API key; TTS and recorded STT, not live microphone transport. |

The [developer tool guide](https://giggy.ai/docs/speech-api#api-developer-tools) also links the API reference, TTS Postman requests and Academy course. Native provider approval and physical microphone/room/call qualification are separate from these examples.

## First recorded transcript

Prepare signed PCM16 mono 16 kHz WAV, 0.5 secondsâ€“12 hours. Run `python -m pip install giggy==0.2.0`, set `GIGGY_API_KEY`, and run this from your application directory:

```python
import os
from giggy import Giggy

giggy = Giggy(api_key=os.environ["GIGGY_API_KEY"])
print(giggy.transcriptions.transcribe("recording.wav", mode="batch")["text"])
```

The SDK submits once, checks durable status, and fetches the signed transcript. Batch is the lowest-cost mode; for higher queue priority, use `mode="fast"`. Both use credits. For provisional text from an uploaded recording, the SDKs offer `transcriptions.stream()`: every `transcript_chunk` replaces the previous preview. Live microphone capture uses the [separate PCM session contract](https://giggy.ai/docs/speech-api#api-stt-streaming). The current framework examples below cover TTS; the [Pipecat Giggy adapter](https://github.com/giggy-hq/pipecat-giggy#speech-to-text) is the existing STT integration.

## Prepare audio for STT

The current STT API accepts signed PCM16 mono 16 kHz WAV. Convert a local recording before calling either SDK:

```bash
ffmpeg -i input.mp3 -ac 1 -ar 16000 -c:a pcm_s16le recording.wav
ffprobe -v error -show_entries stream=codec_name,sample_rate,channels -of default=noprint_wrappers=1 recording.wav
```

Verify `pcm_s16le`, `16000`, and `1`. Renaming an MP3 to `.wav` does not convert it. Batch and Fast both accept 0.5 seconds through 12 hours; choose Batch for the lowest cost or Fast for higher queue priority. The SDKs accept local WAV paths on this API; they do not accept a remote URL or silently transcode another format.

## STT recipes using the current transcript contract

These examples use only the existing transcript text. They do not imply speaker identification, word timestamps, summaries, or sentiment analysis.

**Archive a long recording as searchable text:** after converting to `recording.wav`, run this Python code with an API key. It uses Fast, which costs slightly more credits than Batch.

```python
import os
from pathlib import Path
from giggy import Giggy

text = Giggy(api_key=os.environ["GIGGY_API_KEY"]).transcriptions.transcribe("recording.wav", mode="fast")["text"]
Path("recording.txt").write_text(text, encoding="utf-8")
```

**Flag a phrase in a call recording:** convert the recording to mono WAV, then inspect the final transcript for an exact phrase. This is application-side text matching; it does not classify sentiment or identify speakers.

```python
import os
from giggy import Giggy

text = Giggy(api_key=os.environ["GIGGY_API_KEY"]).transcriptions.transcribe("recording.wav", mode="fast")["text"]
print("Follow up" if "cancel my subscription" in text.casefold() else "No phrase match")
```

**Preview a short recording before its final transcript is ready:** use the [Python](https://github.com/giggy-hq/giggy-python#stream-transcript-revisions-from-an-uploaded-wav) or [Node.js](https://github.com/giggy-hq/giggy-js#stream-transcript-revisions-from-an-uploaded-wav) Streaming example. Replace each provisional `transcript_chunk` with the next one, then verify the canonical result through the generation UUID. Streaming is paid.

## Developer resources

- Documentation: https://giggy.ai/docs/speech-api
- OpenAPI 3.1: https://api.giggy.ai/v1/openapi.json
- Official JavaScript/TypeScript SDK: https://github.com/giggy-hq/giggy-js
- MCP endpoint: https://giggy.ai/mcp
- Pricing: https://giggy.ai/pricing
- MCP setup repository: https://github.com/giggy-hq/giggy-mcp
- [Postman API Collection](postman/Giggy-Speech-API.postman_collection.json) â€” [Public Postman workspace](https://www.postman.com/giggy-ai/giggy-speech-api/overview)
- [Batch TTS with Python](python/basic-tts/README.md)
- [Giggy vs ElevenLabs TTS Comparison](tutorials/02-giggy-vs-elevenlabs/README.md)

## Quick start

Set a Giggy API key and voice UUID:

```bash
export GIGGY_API_KEY="giggy_sk_..."
export GIGGY_VOICE_ID="your-giggy-voice-uuid"
```

Generate an MP3 with the native Giggy text-to-speech REST API:

```bash
audio_url=$(curl -sS --fail -o /dev/null -w "%{redirect_url}" \
  "https://api.giggy.ai/v1/text-to-speech" \
  --header "xi-api-key: ${GIGGY_API_KEY}" \
  --header "content-type: application/json" \
  --header "idempotency-key: quickstart-$(date +%s)-$$" \
  --data "{\"text\":\"Hello from Giggy.\",\"voice_id\":\"${GIGGY_VOICE_ID}\",\"model_id\":\"giggyspeech\",\"mode\":\"batch\",\"output_format\":\"mp3_24000_160\",\"voice_settings\":{\"speed\":1}}") &&
curl --fail "$audio_url" --output speech.mp3
```

Giggy answers `303 See Other` with a signed MP3 URL. Download that URL in a second request without your API key. Do not use `curl -L`: it forwards `xi-api-key` to the storage host.

For framework-specific integrations, use the examples below.

## Core API endpoints

Native Giggy text-to-speech:

```text
POST https://api.giggy.ai/v1/text-to-speech
```

OpenAI-compatible text-to-speech:

```text
POST https://api.giggy.ai/v1/audio/speech
```

Available voices for your Giggy account:

```text
GET https://api.giggy.ai/v1/voices
```

This endpoint requires a bearer token. Use the `voice_id` field from each item in the returned `voices` array.

Public connector voice catalog:

```text
GET https://api.giggy.ai/v1/integrations/voices
```

Vapi custom TTS:

```text
POST https://api.giggy.ai/v1/integrations/vapi/text-to-speech/{voiceId}
```

MCP:

```text
https://giggy.ai/mcp
```

## Authentication

The native Giggy REST API uses:

```text
xi-api-key: $GIGGY_API_KEY
```

The OpenAI-compatible API, Vapi adapter, and MCP use:

```text
Authorization: Bearer $GIGGY_API_KEY
```

Keep Giggy API keys server-side.

## Environment

Set:

```bash
export GIGGY_API_KEY="giggy_sk_..."
export GIGGY_VOICE_ID="your-giggy-voice-uuid"
```

You can get a public voice UUID from:

```text
GET https://api.giggy.ai/v1/voices
```

## Examples

| Example | Directory |
| --- | --- |
| Native Node.js Batch TTS | [node/basic-tts/](node/basic-tts/) |
| Native Node.js Streaming TTS | [node/streaming-tts/](node/streaming-tts/) |
| OpenAI-compatible Node.js | [node/openai-compatible/](node/openai-compatible/) |
| Native Python Batch TTS | [python/basic-tts/](python/basic-tts/) |
| LiveKit Python | [livekit/python/](livekit/python/) |
| Pipecat Python | [pipecat/python/](pipecat/python/) |
| Vapi custom TTS | [vapi/](vapi/) |
| MCP | [mcp/](mcp/) |
| Vercel AI SDK speech and recorded transcription | [vercel-ai-sdk/](vercel-ai-sdk/) |
| TanStack AI recording transcription | [tanstack-ai/](tanstack-ai/) |
| LangChain recording transcription to documents | [langchain/](langchain/) |

## Node.js: Batch TTS

Run:

```bash
node node/basic-tts/index.mjs
```

The example writes:

```text
node/basic-tts/speech.mp3
```

This example uses Batch, Giggy's lowest-cost mode. It uses credits.

## Node.js: Streaming TTS

Run:

```bash
node node/streaming-tts/index.mjs
```

The example progressively writes raw:

```text
PCM16 little-endian
mono
24000 Hz
```

to:

```text
node/streaming-tts/speech.pcm
```

Streaming mode uses the applicable paid Giggy speech mode.

## OpenAI-compatible Node.js

Install:

```bash
cd node/openai-compatible
npm install
```

Run:

```bash
node index.mjs
```

The example uses the official OpenAI JavaScript client but points it at:

```text
https://api.giggy.ai/v1
```

No OpenAI API key is required. Use your Giggy API key.

## Python: Batch TTS

Run:

```bash
python python/basic-tts/main.py
```

This example uses `requests`; install it with `python -m pip install -r tutorials/requirements.txt`.

## LiveKit

See:

```text
livekit/python/README.md
```

Giggy works with LiveKit's OpenAI-compatible TTS plugin by setting a custom API base URL.

This is a compatibility integration, not a native Giggy provider listing in LiveKit.

## Pipecat

See:

```text
pipecat/python/README.md
```

The Pipecat example uses a small `TTSService` adapter because Pipecat's current built-in OpenAI TTS implementation validates voices against OpenAI's own named voice set before making a request.

Giggy voices use UUIDs.

This is a compatibility integration, not a native Giggy provider listing in Pipecat.

## Vapi

See:

```text
vapi/README.md
```

Giggy implements Vapi's custom TTS webhook contract.

This is a custom TTS integration, not a native Giggy provider listing in Vapi.

## MCP

See:

```text
mcp/README.md
```

and the dedicated repository:

```text
https://github.com/giggy-hq/giggy-mcp
```

## Pricing modes

Giggy currently exposes:

```text
batch
fast
streaming
```

Batch generation uses credits at the lowest rate.

Fast, Streaming, OpenAI-compatible, Vapi, and other realtime compatibility paths use the applicable paid speech mode described in Giggy's current documentation.

Always use the live pricing page as the pricing source of truth:

```text
https://giggy.ai/pricing
```

## STT in voice-agent frameworks

Start with the complete [Python recording walkthrough](python/basic-tts/README.md#transcribe-a-recording) or [Node recording walkthrough](node/basic-tts/README.md#transcribe-a-recording). Both existing executables support Batch, Fast and uploaded-WAV Streaming; they log the admitted UUID, reconcile durable status, and save final text.

| Application | Existing path | STT responsibilities |
| --- | --- | --- |
| Archived meeting or phone call | Run the recording walkthrough on a locally converted WAV | Export authorized media, keep its UUID, protect the saved transcript; no speaker attribution or timestamps |
| Live captions | Use the Python microphone or Node PCM replay example in the SDK README | Read WebSocket events concurrently with binary PCM frames; replace provisional text and finish each input explicitly |
| LiveKit voice agent | Existing TTS example plus the [native Giggy STT source PR](https://github.com/livekit/agents/pull/7659) | Keep API keys on the agent server; use the source plugin's streaming STT and Silero endpointing; map cumulative transcript revisions; manage application VAD, turns, interruption and audio playback in the agent |
| Pipecat voice agent | Existing [Giggy STT adapter](https://github.com/giggy-hq/pipecat-giggy#speech-to-text) plus the TTS example here | Follow that adapter's pinned requirements and readiness/frame contract; use its documented duration limits |
| Vapi phone agent | Existing custom TTS configuration; export completed call recordings for the recording walkthrough | Choose a supported Vapi transcriber separately. The custom TTS webhook does not make Giggy a native Vapi STT provider |

Live STT defaults to `wss://api.giggy.ai/v1/audio/transcriptions`: authenticate in upgrade headers, send JSON `start`, wait for `generation_created` and `ready`, then send binary mono LINEAR16 at 8 or 16 kHz. Send JSON `stop` after the real tail and validate `input_complete`, fenced final text and the canonical saved result. There are no per-frame HTTPS requests. Raw sessions use server endpointing by default; `options.endpointing="external"` leaves boundaries to the application. Framework source adapters use external endpointing, 16 kHz PCM and 0.5â€“30 second utterances. Never reconnect or replay ambiguous input automatically. Long conversations need explicit application turn boundaries; this guide does not present a reconnection or automatic retry rail.

For an end-to-end STT â†’ LLM â†’ TTS example, the existing [Giggy voice-agent repository](https://github.com/giggy-ai/giggy-voice-agent) provides a separate server-side bridge with its own README and requirements. The core flow is recognition, a checked LLM reply, then speech synthesis. Do not send provisional text to actions that require a verified final transcript. Stop owned reply/playback work when your application's interruption detector fires.

### Migrating an OpenAI application

For TTS, keep the OpenAI speech client, use `https://api.giggy.ai/v1` as its base URL and your Giggy API key, set `model` to `giggyspeech`, and use a Giggy voice UUID. Choose a supported output format and disable automatic synthesis retries. Follow the existing [OpenAI-compatible Node example](node/openai-compatible/).

For STT, replace `audio.transcriptions.create(...)` with the Python or JavaScript `transcriptions.transcribe` call above. Convert the recording locally to PCM16 mono 16 kHz WAV and consume the SDK's final text. Changing the OpenAI base URL alone is insufficient: Giggy accepts raw WAV authenticated by `xi-api-key`, rather than OpenAI multipart input, and its raw Batch/Fast request returns asynchronous admission. SDK defaults are Batch, the lowest-cost mode; raw REST defaults to Fast. Both use credits. The existing SDK performs submission, durable status reconciliation and final artifact retrieval. Unsupported speaker-analysis and timestamp fields must be removed.

### Migrating an AssemblyAI recording workflow

Convert the original audio/video/URL input locally to a compatible WAV. Replace the SDK transcription call with `transcriptions.transcribe` and consume the final `text`. For explicit control, map submit/status/result to `submit/get/result`; for live audio, use the Giggy readiness and ordered-frame contract rather than AssemblyAI WebSocket messages.

There are no direct Giggy request equivalents for speaker labels, word timestamps, confidence, chapters, sentiment, PII redaction or domain keyterm prompting. Remove those options rather than inventing fields. Any separate text-processing step belongs to your application and must be identified as such.

### Reproducing SDK verification

The Node SDK's existing `test/live-smoke.mjs` checks recorded Fast/SSE when GIGGY_STT_WAV is set; paid checks require GIGGY_RUN_PAID_SMOKE=1. Use an authorized test key and a short fixture with a known reference. Keep generation UUIDs and terminal statuses, never tokens or signed URLs. A successful TTS smoke is not evidence that STT works.

Provider contribution status and links are tracked in [upstream-submissions.md](docs/upstream-submissions.md). A fork, patch or submitted PR is different from an accepted provider shipped by the upstream framework.

## Partner integrations

| Partner | Current integration | Release status |
| --- | --- | --- |
| LiveKit | [Native Giggy TTS and WebSocket STT](https://github.com/livekit/agents/pull/7659); install the PR source for streaming STT | Open upstream PR; not a released plugin |
| Pipecat | [Giggy-maintained TTS and WebSocket STT](https://github.com/giggy-hq/pipecat-giggy#speech-to-text); install pipecat-giggy==0.3.3 | Released 0.3.3; earlier 0.2.0 retains its previous transport |
| Jambonz | Custom STT WebSocket URL `wss://api.giggy.ai/v1/audio/transcriptions`, Bearer upgrade header, mono LINEAR16 at 8/16 kHz; standard start/binary audio/stop | Server supports Jambonz callSid metadata; protocol replay verified, partner live-call qualification not claimed |

New integrations use `https://api.giggy.ai/v1`; legacy `https://giggy.ai/v1` remains supported. Both enter the canonical authorization, admission, worker and billing rails. LiveKit and Pipecat can use the existing `prepare` control with external endpointing to overlap decoding and endpoint confirmation; this does not drop audio or change billing. See each adapter's source README for limits and lifecycle handling. Completed recordings retain the separate HTTPS upload/status/result contract.
