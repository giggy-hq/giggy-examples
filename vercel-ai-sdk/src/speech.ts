import type { SpeechModelV3 } from '@ai-sdk/provider';
import { randomUUID } from 'node:crypto';

export interface GiggyModelConfig {
  apiKey: string;
  baseURL: string;
  fetch: typeof globalThis.fetch;
}

export function createSpeechModel(config: GiggyModelConfig, modelId = 'giggyspeech'): SpeechModelV3 {
  return {
    specificationVersion: 'v3',
    provider: 'giggy',
    modelId,
    async doGenerate(options) {
      const voiceId = options.voice;
      if (typeof voiceId !== 'string' || !voiceId.trim()) throw new TypeError('Giggy TTS requires a voice UUID in the voice option.');
      const requestBody = {
        text: options.text,
        voice_id: voiceId,
        model_id: 'giggyspeech',
        mode: 'batch',
        output_format: 'mp3_24000_160',
      };
      const response = await config.fetch(config.baseURL + '/text-to-speech', {
        method: 'POST',
        headers: {
          ...options.headers,
          'xi-api-key': config.apiKey,
          'content-type': 'application/json',
          'idempotency-key': randomUUID(),
        },
        body: JSON.stringify(requestBody),
        signal: options.abortSignal,
      });
      if (!response.ok) {
        throw new Error(
          `Giggy TTS failed with HTTP ${response.status}; request not retried.`,
        );
      }
      const mediaType = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (mediaType !== 'audio/mpeg') throw new Error('Giggy TTS returned a non-MP3 response.');
      const audio = new Uint8Array(await response.arrayBuffer());
      if (!audio.length) throw new Error('Giggy returned an empty MP3 response.');
      return {
        audio,
        warnings: [],
        request: { body: JSON.stringify(requestBody) },
        response: {
          timestamp: new Date(),
          modelId,
          headers: Object.fromEntries(response.headers.entries()),
          body: { byteLength: audio.length, contentType: response.headers.get('content-type') },
        },
      };
    },
  };
}
