import { customProvider } from 'ai';
import { createSpeechModel } from './speech.js';
import { createTranscriptionModel, type GiggyTranscriptionSettings } from './transcription.js';

export interface GiggyProviderOptions extends GiggyTranscriptionSettings {
  apiKey?: string;
  baseURL?: string;
  fetch?: typeof globalThis.fetch;
}

function resolveBaseUrl(value: string): string {
  const url = new URL(value);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash || url.pathname.replace(/\/+$/, '') !== '/v1' || !['https:', ...(loopback ? ['http:'] : [])].includes(url.protocol))
    throw new TypeError('Giggy baseURL must be HTTPS without embedded credentials, query, or fragment, except HTTP loopback development.');
  return value.replace(/\/+$/, '');
}

export function createGiggy(options: GiggyProviderOptions = {}) {
  const apiKey = options.apiKey || process.env.GIGGY_API_KEY;
  if (!apiKey) throw new Error('Provide apiKey or set GIGGY_API_KEY in the server environment.');
  const config = {
    apiKey,
    baseURL: resolveBaseUrl(options.baseURL || 'https://api.giggy.ai/v1'),
    fetch: options.fetch || globalThis.fetch,
  };
  return customProvider({
    speechModels: { giggyspeech: createSpeechModel(config) },
    transcriptionModels: {
      'giggyspeech-stt': createTranscriptionModel(config, {
        timeoutMs: options.timeoutMs,
        pollIntervalMs: options.pollIntervalMs,
      }),
    },
  });
}

export const giggy = createGiggy;
