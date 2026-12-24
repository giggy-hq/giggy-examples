import type { TranscriptionModelV3 } from '@ai-sdk/provider';
import { randomUUID } from 'node:crypto';
import type { GiggyModelConfig } from './speech.js';

export interface GiggyTranscriptionSettings {
  timeoutMs?: number;
  pollIntervalMs?: number;
}

type GiggyOptions = { mode?: 'batch' | 'fast'; language?: string; clientRequestId?: string; timeoutMs?: number; pollIntervalMs?: number };
type Generation = { generation_uuid: string; status: string; result?: { url?: string }; error?: string; failure_reason?: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateWav(audio: Uint8Array): void {
  if (audio.length < 44 || String.fromCharCode(...audio.subarray(0, 4)) !== 'RIFF' || String.fromCharCode(...audio.subarray(8, 12)) !== 'WAVE')
    throw new TypeError('Giggy recorded STT requires a PCM16 mono 16 kHz WAV file.');
  const view = new DataView(audio.buffer, audio.byteOffset, audio.byteLength);
  let offset = 12;
  let validFormat = false;
  let dataSize = 0;
  while (offset + 8 <= audio.length) {
    const id = String.fromCharCode(...audio.subarray(offset, offset + 4));
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (start + size > audio.length) throw new TypeError('WAV contains an invalid chunk boundary.');
    if (id === 'fmt ' && size >= 16) validFormat = view.getUint16(start, true) === 1 && view.getUint16(start + 2, true) === 1 && view.getUint32(start + 4, true) === 16000 && view.getUint16(start + 14, true) === 16;
    if (id === 'data') dataSize = size;
    offset = start + size + (size & 1);
  }
  if (!validFormat || dataSize < 16000) throw new TypeError('WAV must contain at least 0.5 seconds of PCM16 mono 16 kHz audio.');
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(signal.reason || new Error('Transcription aborted.'));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(done, ms);
    function done() { signal?.removeEventListener('abort', abort); resolve(); }
    function abort() { clearTimeout(timer); signal?.removeEventListener('abort', abort); reject(signal?.reason || new Error('Transcription aborted.')); }
    signal?.addEventListener('abort', abort, { once: true });
  });
}

function readOptions(providerOptions: unknown, defaults: GiggyTranscriptionSettings): Required<GiggyTranscriptionSettings> & GiggyOptions {
  const raw = (providerOptions && typeof providerOptions === 'object' ? (providerOptions as Record<string, unknown>).giggy : undefined) as GiggyOptions | undefined;
  const mode = raw?.mode ?? 'batch';
  if (mode !== 'batch' && mode !== 'fast') throw new TypeError('Giggy transcription mode must be batch or fast.');
  const timeoutMs = raw?.timeoutMs ?? defaults.timeoutMs ?? 1800000;
  const pollIntervalMs = raw?.pollIntervalMs ?? defaults.pollIntervalMs ?? 2500;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 1800000) throw new RangeError('timeoutMs must be between 1 ms and 30 minutes.');
  if (!Number.isSafeInteger(pollIntervalMs) || pollIntervalMs < 50 || pollIntervalMs > 60000) throw new RangeError('pollIntervalMs must be between 50 ms and 60 seconds.');
  if (raw?.clientRequestId && !UUID.test(raw.clientRequestId)) throw new TypeError('clientRequestId must be a UUID.');
  return { ...raw, mode, timeoutMs, pollIntervalMs };
}

export function createTranscriptionModel(config: GiggyModelConfig, settings: GiggyTranscriptionSettings = {}, modelId = 'giggyspeech-stt'): TranscriptionModelV3 {
  const attempted = new WeakSet<object>();
  return {
    specificationVersion: 'v3',
    provider: 'giggy',
    modelId,
    async doGenerate(options) {
      if (attempted.has(options)) throw new Error('This transcription request was already submitted; reconcile its generation instead of retrying.');
      attempted.add(options);
      const audio = typeof options.audio === 'string' ? new Uint8Array(Buffer.from(options.audio, 'base64')) : new Uint8Array(options.audio);
      validateWav(audio);
      const args = readOptions(options.providerOptions, settings);
      const requestId = args.clientRequestId || randomUUID();
      const query = new URLSearchParams({ mode: args.mode || 'batch', client_request_id: requestId });
      if (args.language) query.set('language', args.language);
      const deadline = Date.now() + args.timeoutMs;
      const timeoutSignal = AbortSignal.timeout(args.timeoutMs);
      const signal = options.abortSignal ? AbortSignal.any([options.abortSignal, timeoutSignal]) : timeoutSignal;
      const headers = { 'xi-api-key': config.apiKey, 'content-type': 'audio/wav', ...options.headers };
      const request = await config.fetch(config.baseURL + '/audio/transcriptions?' + query.toString(), {
        method: 'POST', headers, body: audio, signal,
      });
      if (request.status !== 202) throw new Error('Giggy transcription admission returned HTTP ' + request.status + '; upload was not retried.');
      const admission = await request.json() as { generation?: Generation } & Generation;
      const generationId = admission.generation?.generation_uuid || admission.generation_uuid;
      if (typeof generationId !== 'string' || !UUID.test(generationId)) throw new Error('Giggy admission response omitted a valid generation UUID.');
      let generation: Generation | undefined;
      while (Date.now() < deadline) {
        signal.throwIfAborted();
        const statusResponse = await config.fetch(config.baseURL + '/generations/' + encodeURIComponent(generationId), { headers: { 'xi-api-key': config.apiKey }, signal });
        if (!statusResponse.ok) throw new Error('Giggy generation lookup failed with HTTP ' + statusResponse.status + '.');
        const statusPayload = await statusResponse.json() as { generation?: Generation } & Generation;
        generation = statusPayload.generation || statusPayload;
        if (generation.generation_uuid !== generationId) throw new Error('Giggy generation identity changed during polling.');
        if (generation.status === 'completed') break;
        if (generation.status === 'failed' || generation.status === 'cancelled' || generation.status === 'admission_failed') throw new Error('Giggy transcription ended with status ' + generation.status + '.');
        await sleep(Math.min(args.pollIntervalMs, Math.max(1, deadline - Date.now())), signal);
      }
      if (!generation || generation.status !== 'completed') throw new Error('Giggy transcription exceeded the configured deadline; inspect generation ' + generationId + ' before taking action.');
      const signedUrl = generation.result?.url;
      if (!signedUrl || new URL(signedUrl).protocol !== 'https:') throw new Error('Completed Giggy generation has no valid signed transcript URL.');
      const artifact = await config.fetch(signedUrl, { signal });
      if (!artifact.ok) throw new Error('Signed transcript download failed with HTTP ' + artifact.status + '.');
      const transcript = await artifact.json() as { text?: unknown; language?: unknown; audio_duration_ms?: unknown };
      if (typeof transcript.text !== 'string') throw new Error('Giggy transcript artifact did not contain text.');
      return {
        text: transcript.text,
        segments: [],
        language: typeof transcript.language === 'string' ? transcript.language : undefined,
        durationInSeconds: typeof transcript.audio_duration_ms === 'number' ? transcript.audio_duration_ms / 1000 : undefined,
        warnings: [],
        request: { body: '[binary WAV omitted]' },
        response: { timestamp: new Date(), modelId, body: { generation_uuid: generationId, status: generation.status } },
      };
    },
  };
}
