import type { TranscriptionAdapter, TranscriptionOptions, TranscriptionResult } from '@tanstack/ai';
import { randomUUID } from 'node:crypto';

export interface GiggyTranscriptionConfig {
  apiKey: string;
  timeoutMs?: number;
  pollIntervalMs?: number;
  fetch?: typeof globalThis.fetch;
}

export interface GiggyTranscriptionOptions {
  clientRequestId?: string;
}

const MODEL = 'giggyspeech-stt';
const API = 'https://api.giggy.ai/v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function readWav(audio: TranscriptionOptions['audio']): Promise<Uint8Array> {
  let bytes: Uint8Array;
  if (typeof audio === 'string') {
    if (!audio.length || audio.length % 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(audio))
      throw new TypeError('audio must be base64 WAV data, not a path or URL.');
    bytes = new Uint8Array(Buffer.from(audio, 'base64'));
  } else if (audio instanceof Blob) bytes = new Uint8Array(await audio.arrayBuffer());
  else if (audio instanceof ArrayBuffer) bytes = new Uint8Array(audio.slice(0));
  else throw new TypeError('audio must be a File, Blob, ArrayBuffer or base64 WAV string.');
  if (bytes.length < 44) throw new TypeError('Use PCM16 mono 16 kHz WAV audio.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE' || view.getUint32(4, true) + 8 !== bytes.length)
    throw new TypeError('WAV RIFF length or header is invalid.');
  let offset = 12, format = false, dataSize: number | undefined;
  while (offset + 8 <= bytes.length) {
    const id = tag(offset), size = view.getUint32(offset + 4, true), start = offset + 8;
    const next = start + size + (size & 1);
    if (next > bytes.length) throw new TypeError('WAV chunk boundary is invalid.');
    if (id === 'fmt ') {
      if (format || size < 16 || view.getUint16(start, true) !== 1 || view.getUint16(start + 2, true) !== 1 ||
          view.getUint32(start + 4, true) !== 16000 || view.getUint32(start + 8, true) !== 32000 ||
          view.getUint16(start + 12, true) !== 2 || view.getUint16(start + 14, true) !== 16)
        throw new TypeError('Use PCM16 mono 16 kHz WAV audio.');
      format = true;
    }
    if (id === 'data') {
      if (dataSize !== undefined || size % 2) throw new TypeError('WAV data chunk is invalid.');
      dataSize = size;
    }
    offset = next;
  }
  if (offset !== bytes.length || !format || dataSize === undefined || dataSize < 16000 || dataSize > 1382400000)
    throw new TypeError('Batch recording must contain 0.5 seconds–12 hours of PCM16 mono 16 kHz audio.');
  return bytes;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(done, ms);
    function done() { signal.removeEventListener('abort', abort); resolve(); }
    function abort() { clearTimeout(timer); signal.removeEventListener('abort', abort); reject(signal.reason); }
    signal.addEventListener('abort', abort, { once: true });
  });
}

/** Server-side recording transcription. No live input, automatic retries or audio conversion. */
export function createGiggyTranscription(config: GiggyTranscriptionConfig): TranscriptionAdapter<typeof MODEL, GiggyTranscriptionOptions> {
  if (typeof config.apiKey !== 'string' || !config.apiKey.trim()) throw new TypeError('Provide a server-side Giggy apiKey.');
  const timeoutMs = config.timeoutMs ?? 1800000, pollIntervalMs = config.pollIntervalMs ?? 2500;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 43200000) throw new RangeError('timeoutMs must be 1–43200000.');
  if (!Number.isSafeInteger(pollIntervalMs) || pollIntervalMs < 50 || pollIntervalMs > 60000) throw new RangeError('pollIntervalMs must be 50–60000.');
  const request = config.fetch ?? globalThis.fetch;
  const apiKey = config.apiKey;
  return new class implements TranscriptionAdapter<typeof MODEL, GiggyTranscriptionOptions> {
    readonly kind = 'transcription' as const;
    readonly name = 'giggy';
    readonly model = MODEL;
    declare '~types': { providerOptions: GiggyTranscriptionOptions };
    async transcribe(options: TranscriptionOptions<GiggyTranscriptionOptions>): Promise<TranscriptionResult> {
      let generationId: string | undefined;
      try {
        if (options.model !== MODEL) throw new TypeError('Unsupported Giggy adapter model.');
        if (options.prompt !== undefined || (options.responseFormat !== undefined && options.responseFormat !== 'json'))
          throw new TypeError('Prompt, subtitle and alternate response formats are not supported.');
        if (options.language !== undefined && (typeof options.language !== 'string' || !options.language.trim()))
          throw new TypeError('language must be a nonempty string.');
        const modelOptions = options.modelOptions ?? {};
        if (!modelOptions || typeof modelOptions !== 'object' || Array.isArray(modelOptions) ||
            Object.keys(modelOptions).some(key => key !== 'clientRequestId')) throw new TypeError('Unsupported Giggy transcription option.');
        const clientRequestId = modelOptions.clientRequestId ?? randomUUID();
        if (typeof clientRequestId !== 'string' || !UUID.test(clientRequestId)) throw new TypeError('clientRequestId must be a UUID.');
        const timeout = AbortSignal.timeout(timeoutMs);
        const signal = options.abortSignal ? AbortSignal.any([options.abortSignal, timeout]) : timeout;
        signal.throwIfAborted();
        const audio = await readWav(options.audio);
        signal.throwIfAborted();
        const query = new URLSearchParams({ mode: 'batch', client_request_id: clientRequestId });
        if (options.language !== undefined) query.set('language', options.language);
        options.logger.request('Giggy Batch recording transcription', { provider: 'giggy', model: MODEL });
        const response = await request(`${API}/audio/transcriptions?${query}`, {
          method: 'POST', headers: { 'xi-api-key': apiKey, 'content-type': 'audio/wav' },
          body: audio as BodyInit, signal, redirect: 'error', credentials: 'omit',
        });
        if (response.status !== 202) throw new Error(`Giggy admission returned HTTP ${response.status}; upload was not retried.`);
        const admission = await response.json() as { generation?: { generation_uuid?: unknown } };
        const id = admission?.generation?.generation_uuid;
        if (typeof id !== 'string' || !UUID.test(id)) throw new Error('Giggy admission omitted a valid generation UUID; do not retry an ambiguous upload.');
        generationId = id;
        while (true) {
          signal.throwIfAborted();
          const status: Response = await request(`${API}/generations/${id}`, {
            headers: { 'xi-api-key': apiKey }, signal, redirect: 'error', credentials: 'omit',
          });
          if (!status.ok) throw new Error(`Giggy generation ${id} lookup returned HTTP ${status.status}.`);
          const generation = (await status.json() as { generation?: { generation_uuid?: unknown; status?: string; result?: { url?: unknown } } }).generation;
          if (generation?.generation_uuid !== id) throw new Error('Giggy generation identity changed during polling.');
          if (typeof generation.status !== 'string') throw new Error('Giggy generation status is invalid.');
          if (['failed', 'cancelled', 'admission_failed'].includes(generation.status))
            throw new Error(`Giggy transcription ${id} ended with status ${generation.status}.`);
          if (generation.status === 'completed') {
            const rawUrl = generation.result?.url;
            if (typeof rawUrl !== 'string') throw new Error(`Giggy transcript ${id} is no longer available.`);
            const url = new URL(rawUrl);
            if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid signed transcript URL.');
            const artifact = await request(url, { signal, redirect: 'error', credentials: 'omit' });
            if (!artifact.ok) throw new Error(`Giggy transcript ${id} download returned HTTP ${artifact.status}.`);
            const result = await artifact.json() as { text?: unknown; model?: unknown; audio_duration_ms?: unknown; languages?: unknown };
            if (typeof result?.text !== 'string' || typeof result.model !== 'string' || !result.model.trim())
              throw new Error(`Giggy transcript ${id} omitted required text or model metadata.`);
            const output: TranscriptionResult = { id, model: result.model, text: result.text };
            if (result.audio_duration_ms !== undefined) {
              if (typeof result.audio_duration_ms !== 'number' || !Number.isFinite(result.audio_duration_ms) || result.audio_duration_ms < 0)
                throw new Error('Giggy transcript duration is invalid.');
              output.duration = result.audio_duration_ms / 1000;
            }
            if (Array.isArray(result.languages) && result.languages.length === 1 && typeof result.languages[0] === 'string' && result.languages[0].trim())
              output.language = result.languages[0];
            return output;
          }
          if (generation.status !== 'queued' && generation.status !== 'processing') throw new Error('Giggy returned an unknown generation status.');
          await wait(pollIntervalMs, signal);
        }
      } catch (error) {
        options.logger.errors('Giggy recording transcription failed', { generationId, category: 'transcription_failed' });
        if (options.abortSignal?.aborted) throw options.abortSignal.reason;
        if (error instanceof DOMException && error.name === 'TimeoutError')
          throw new Error(`Giggy transcription ${generationId ?? '(admission UUID not received)'} timed out; inspect the operation before resubmitting.`, { cause: error });
        throw error;
      }
    }
  }();
}
