# Giggy recording transcription for TanStack AI

Giggy-maintained recording transcription adapter for `@tanstack/ai` 1.0.1 and Node.js 22 or newer. Offline tests exercise the real TanStack activity. Hosted speech qualification and acceptance into the TanStack catalog are separate.

The adapter submits an existing recording once to Giggy's queued Batch mode, the lowest-cost mode (it uses credits), polls the same generation and retrieves its final transcript. It uses the public speech API directly and does not alter the Giggy SDK or website.

## Install

```bash
npm install @giggy-ai/tanstack-ai-adapter @tanstack/ai
```

Use the adapter from a server-side Node.js module:

```js
import { readFile } from 'node:fs/promises';
import { generateTranscription } from '@tanstack/ai';
import { createGiggyTranscription } from '@giggy-ai/tanstack-ai-adapter';

const recording = await readFile('recording.wav');
const result = await generateTranscription({
  adapter: createGiggyTranscription({ apiKey: process.env.GIGGY_API_KEY }),
  audio: new Blob([recording], { type: 'audio/wav' }),
  threadId: 'recording-transcription',
  debug: false,
});
console.log(result.text);
```

Running that example submits a real Batch operation. The automated tests use mocked transports only and make no speech requests. Keep the API key on the server.

## Input and output

- Input is an existing PCM16 mono 16 kHz WAV recording, 0.5 seconds–12 hours, supplied as a `File`, `Blob`, `ArrayBuffer` or base64 string. The whole recording is held in memory (about 1.4 GB for 12 hours), so use a `File` or `Blob` rather than base64 for long ones. Convert other media locally first. Paths, URLs and data URLs are rejected; the adapter does not fetch or convert media.
- Optional `language` is forwarded to Giggy. Omit it for automatic detection. `modelOptions.clientRequestId` accepts an explicit UUID for reconciliation; it does not authorize retries. Other model options and prompts are rejected before admission. `responseFormat` can be omitted or `json`; subtitle and alternate formats are unsupported.
- `result.id` is the admitted generation UUID. `result.model` is the actual model reported by the final artifact. Missing required model metadata fails explicitly; the adapter does not substitute its `giggyspeech-stt` integration identifier for an observed model name.
- Duration is returned in seconds only when the artifact provides valid `audio_duration_ms`. Language is returned only for an unambiguous single entry in `languages`. Word timings, segments, speakers and usage counts are omitted.
- This adapter transcribes recordings. Live microphone PCM is supported separately by Giggy's existing SDKs and Pipecat integration. TanStack's `stream: true` wraps delivery of a completed result; it does not turn this adapter into live microphone input or incremental speech recognition.

## Failure and privacy behavior

The adapter forwards TanStack's per-request `abortSignal`, limits total work with `timeoutMs` (default 30 minutes, maximum 12 hours; raise it for long recordings), and polls at `pollIntervalMs` (default 2.5 seconds). Caller cancellation or timeout stops local HTTP work; it does not claim to cancel or refund an already admitted Batch operation. Inspect the generation before resubmitting after an ambiguous failure.

Failed, cancelled and admission-failed generations stop immediately. Unknown states, changed generation identity, unavailable artifacts and missing required fields fail explicitly. No upload or failed request is automatically retried. HTTP redirects are refused. Signed transcript downloads omit authentication headers and cookies. There is no new hosting service or persistent audio file.

Adapter logger calls contain only operation metadata. TanStack itself emits activity events containing result text and can pass inputs/results to caller-configured middleware. Review your application's event/debug/middleware settings before using sensitive audio. This adapter installs no analytics provider and changes no consent settings.

## Validation boundary

Tests cover the actual TanStack activity call, accepted representations, WAV/options validation, terminal states, identity, signed artifact access, cancellation, deadlines and no replay. Package checks verify compiled exports, types and license. These are offline checks; no production speech inference, performance guarantee or platform acceptance is claimed.

[Existing API documentation](https://giggy.ai/docs/speech-api) · [Official JavaScript SDK](https://github.com/giggy-ai/giggy-js)
