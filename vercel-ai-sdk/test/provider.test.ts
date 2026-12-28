import test from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { generateSpeech, transcribe } from 'ai';
import { createGiggy } from '@giggy-ai/vercel-ai-sdk-provider';
import { createSpeechModel } from '../src/speech.js';
import { createTranscriptionModel } from '../src/transcription.js';

function testWav(): Uint8Array {
  const bytes = new Uint8Array(44 + 16000);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode('RIFF'), 0);
  view.setUint32(4, bytes.length - 8, true);
  bytes.set(new TextEncoder().encode('WAVEfmt '), 8);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  bytes.set(new TextEncoder().encode('data'), 36);
  view.setUint32(40, 16000, true);
  return bytes;
}

test('speech model sends native MP3 request and returns audio bytes', async () => {
  let observed: RequestInit | undefined;
  let download: RequestInit | undefined;
  const model = createSpeechModel({ apiKey: 'giggy_sk_test', baseURL: 'https://api.giggy.ai/v1', fetch: async (url, init) => {
    if (String(url).endsWith('/text-to-speech')) {
      observed = init;
      return new Response(null, { status: 303, headers: { location: 'https://artifact.example/speech.mp3' } });
    }
    download = init;
    return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
  } });
  const result = await model.doGenerate({ text: 'hello', voice: 'voice-uuid' });
  assert.deepEqual(Array.from(result.audio as Uint8Array), [1, 2, 3]);
  assert.equal((JSON.parse(String(observed?.body))).output_format, 'mp3_24000_160');
  assert.ok((observed?.headers as Record<string, string>)['idempotency-key']);
  assert.equal(observed?.redirect, 'manual');
  assert.equal(new Headers(download?.headers).has('xi-api-key'), false);
});

test('speech model rejects non-MP3 content type and empty MP3 output', async () => {
  const makeModel = (response: Response) => createSpeechModel({ apiKey: 'giggy_sk_test', baseURL: 'https://api.giggy.ai/v1', fetch: async (url) => String(url).endsWith('/text-to-speech') ? new Response(null, { status: 303, headers: { location: 'https://artifact.example/speech.mp3' } }) : response });
  await assert.rejects(Promise.resolve(makeModel(new Response('{"error":"no audio"}', { status: 200, headers: { 'content-type': 'application/json' } })).doGenerate({ text: 'hello', voice: 'voice-uuid' })), /non-MP3/);
  await assert.rejects(Promise.resolve(makeModel(new Response(new Uint8Array(), { status: 200, headers: { 'content-type': 'audio/mpeg' } })).doGenerate({ text: 'hello', voice: 'voice-uuid' })), /empty MP3/);
});

test('speech model accepts a direct 200 audio response with one request', async () => {
  let calls = 0;
  const model = createSpeechModel({ apiKey: 'giggy_sk_test', baseURL: 'https://api.giggy.ai/v1', fetch: async () => { calls++; return new Response(new Uint8Array([4, 5]), { status: 200, headers: { 'content-type': 'audio/mpeg' } }); } });
  const result = await model.doGenerate({ text: 'hello', voice: 'voice-uuid' });
  assert.deepEqual(Array.from(result.audio as Uint8Array), [4, 5]);
  assert.equal(calls, 1);
});

test('downloads refuse non-HTTPS URLs and keep the signed URL and key out of errors and results', async () => {
  const signed = 'https://artifact.example/file?sig=SIGNED';
  const id = '00000000-0000-4000-8000-000000000000';
  const run = async (location: string | undefined, download: () => Promise<Response>) => {
    const seen: Array<RequestInit | undefined> = [];
    const config = { apiKey: 'giggy_sk_test', baseURL: 'https://api.giggy.ai/v1', fetch: async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/text-to-speech')) return new Response(null, { status: 303, headers: { 'request-id': 'g1', ...(location === undefined ? {} : { location }) } });
      if (url.includes('/audio/transcriptions?')) { assert.equal(init?.redirect, 'error'); return Response.json({ generation: { generation_uuid: id, status: 'queued' } }, { status: 202 }); }
      if (url.includes('/generations/')) { assert.equal(init?.redirect, 'error'); return Response.json({ generation: { generation_uuid: id, status: 'completed', result: { url: location } } }); }
      seen.push(init);
      return download();
    } };
    const results = await Promise.allSettled([
      createSpeechModel(config).doGenerate({ text: 'hello', voice: 'voice-uuid' }),
      createTranscriptionModel(config).doGenerate({ audio: testWav(), mediaType: 'audio/wav' }),
    ]);
    for (const init of seen) {
      assert.equal(new Headers(init?.headers).has('xi-api-key'), false);
      assert.equal(init?.redirect, 'error');
    }
    return { seen, errors: results.map((result) => { assert.equal(result.status, 'rejected'); return inspect((result as PromiseRejectedResult).reason, { depth: 9, showHidden: true }); }) };
  };
  for (const location of ['http://artifact.example/file?sig=SIGNED', 'file:///SIGNED', '/SIGNED', 'https://SIGNED:bad', undefined]) {
    const { seen, errors } = await run(location, async () => new Response('x'));
    assert.equal(seen.length, 0);
    for (const error of errors) { assert.match(error, /no valid HTTPS/); assert.doesNotMatch(error, /SIGNED|giggy_sk_/); }
  }
  for (const download of [async () => new Response('denied', { status: 403 }), async () => { throw new Error('request to ' + signed + ' failed'); }]) {
    const { seen, errors } = await run(signed, download);
    assert.equal(seen.length, 2);
    for (const error of errors) { assert.match(error, /download failed/); assert.doesNotMatch(error, /SIGNED|giggy_sk_/); }
  }
  const model = createSpeechModel({ apiKey: 'giggy_sk_test', baseURL: 'https://api.giggy.ai/v1', fetch: async (input) => String(input).endsWith('/text-to-speech')
    ? new Response(null, { status: 303, headers: { location: signed, 'request-id': 'g1' } })
    : new Response(new Uint8Array([1]), { headers: { 'content-type': 'audio/mpeg' } }) });
  const result = await model.doGenerate({ text: 'hello', voice: 'voice-uuid' });
  assert.equal(result.response.headers?.['request-id'], 'g1');
  assert.doesNotMatch(JSON.stringify(result), /SIGNED/);
});

test('recording model waits for durable completion and omits credentials on signed artifact', async () => {
  const key = 'giggy_sk_private';
  const requestHeaders: Headers[] = [];
  const model = createTranscriptionModel({ apiKey: key, baseURL: 'https://api.giggy.ai/v1', fetch: async (input, init) => {
    requestHeaders.push(new Headers(init?.headers));
    const url = String(input);
    if (url.includes('/audio/transcriptions?')) return new Response(JSON.stringify({ generation: { generation_uuid: '00000000-0000-4000-8000-000000000000', status: 'queued' } }), { status: 202 });
    if (url.includes('/generations/')) return new Response(JSON.stringify({ generation: { generation_uuid: '00000000-0000-4000-8000-000000000000', status: 'completed', result: { url: 'https://artifact.example/result.json' } } }), { status: 200 });
    return new Response(JSON.stringify({ text: 'final words', language: 'en', audio_duration_ms: 1000 }), { status: 200 });
  } }, { pollIntervalMs: 50 });
  const result = await Promise.resolve(model.doGenerate({ audio: testWav(), mediaType: 'audio/wav' }));
  assert.equal(result.text, 'final words');
  assert.equal(requestHeaders.at(-1)?.has('xi-api-key'), false);
});

test('recording model makes one upload attempt after admission errors', async () => {
  let uploads = 0;
  const model = createTranscriptionModel({ apiKey: 'giggy_sk_test', baseURL: 'https://api.giggy.ai/v1', fetch: async () => { uploads++; throw new Error('connection lost'); } });
  await assert.rejects(Promise.resolve(model.doGenerate({ audio: testWav(), mediaType: 'audio/wav' })), /connection lost/);
  assert.equal(uploads, 1);
  for (const status of ['failed', 'cancelled', 'admission_failed']) {
    let terminalUploads = 0;
    let lookups = 0;
    const generationId = '00000000-0000-4000-8000-000000000000';
    const terminalModel = createTranscriptionModel({ apiKey: 'giggy_sk_test', baseURL: 'https://api.giggy.ai/v1', fetch: async (input) => {
      if (String(input).includes('/audio/transcriptions?')) {
        terminalUploads++;
        return Response.json({ generation: { generation_uuid: generationId, status: 'queued' } }, { status: 202 });
      }
      if (!String(input).includes('/generations/')) throw new Error('Terminal generation must not download an artifact.');
      lookups++;
      return Response.json({ generation: { generation_uuid: generationId, status } });
    } }, { timeoutMs: 210, pollIntervalMs: 50 });
    await assert.rejects(Promise.resolve(terminalModel.doGenerate({ audio: testWav(), mediaType: 'audio/wav' })), new RegExp('ended with status ' + status));
    assert.equal(terminalUploads, 1);
    assert.equal(lookups, 1);
  }
});

test('rejects unsupported audio and invalid base URLs', async () => {
  assert.throws(() => createGiggy({ apiKey: 'key', baseURL: 'http://example.com/v1' }), /HTTPS/);
  const model = createTranscriptionModel({ apiKey: 'giggy_sk_test', baseURL: 'https://api.giggy.ai/v1', fetch: globalThis.fetch });
  await assert.rejects(Promise.resolve(model.doGenerate({ audio: new Uint8Array(10), mediaType: 'audio/wav' })), /PCM16 mono 16 kHz WAV/);
});

test('registers through customProvider for the current AI SDK speech and transcription calls', async () => {
  let generation = 0;
  const provider = createGiggy({ apiKey: 'giggy_sk_test', pollIntervalMs: 50, fetch: async (input) => {
    const url = String(input);
    if (url.endsWith('/text-to-speech')) return new Response(null, { status: 303, headers: { location: 'https://artifact.example/speech.mp3' } });
    if (url.endsWith('/speech.mp3')) return new Response(new Uint8Array([1, 2]), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
    if (url.includes('/audio/transcriptions?')) return new Response(JSON.stringify({ generation: { generation_uuid: '00000000-0000-4000-8000-000000000000', status: 'queued' } }), { status: 202 });
    if (url.includes('/generations/')) return new Response(JSON.stringify({ generation: { generation_uuid: '00000000-0000-4000-8000-000000000000', status: 'completed', result: { url: 'https://artifact.example/result.json' } } }), { status: 200 });
    generation++;
    return new Response(JSON.stringify({ text: 'final words' }), { status: 200 });
  } });
  const speech = await generateSpeech({ model: provider.speechModel('giggyspeech'), text: 'hello', voice: 'voice-uuid', maxRetries: 0 });
  const transcript = await transcribe({ model: provider.transcriptionModel('giggyspeech-stt'), audio: testWav(), maxRetries: 0 });
  assert.equal(speech.audio.uint8Array.byteLength, 2);
  assert.equal(transcript.text, 'final words');
  assert.equal(generation, 1);
});
