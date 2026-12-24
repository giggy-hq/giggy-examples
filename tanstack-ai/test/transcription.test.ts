import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTranscription } from '@tanstack/ai';
import { createGiggyTranscription } from '../src/transcription.js';

const ID = '00000000-0000-4000-8000-000000000001';
const KEY = 'offline-fixture-key';
function wav(dataSize = 16000): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + dataSize), bytes = new Uint8Array(buffer), view = new DataView(buffer);
  bytes.set(new TextEncoder().encode('RIFF'), 0); view.setUint32(4, bytes.length - 8, true);
  bytes.set(new TextEncoder().encode('WAVEfmt '), 8); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  bytes.set(new TextEncoder().encode('data'), 36); view.setUint32(40, dataSize, true);
  return buffer;
}
type Options = Parameters<ReturnType<typeof createGiggyTranscription>['transcribe']>[0];
// Unit calls use only the adapter's logger methods; the integration case uses TanStack's real logger.
const logger = { request() {}, errors() {} } as unknown as Options['logger'];
function options(extra: Partial<Options> = {}): Options { return { model: 'giggyspeech-stt', audio: wav(), logger, ...extra }; }
function fixture(settings: { status?: string; artifact?: unknown; changedId?: boolean; responseCode?: number } = {}) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = String(input); calls.push({ url, init });
    if (url.includes('/audio/transcriptions?')) return Response.json({ generation: { generation_uuid: ID, status: 'queued' } }, { status: settings.responseCode ?? 202 });
    if (url.includes('/generations/')) return Response.json({ generation: {
      generation_uuid: settings.changedId ? '00000000-0000-4000-8000-000000000002' : ID,
      status: settings.status ?? 'completed', result: { url: 'https://artifact.example/transcript?signature=fixture' },
    } });
    assert.equal(new Headers(init?.headers).has('xi-api-key'), false);
    assert.equal(init?.credentials, 'omit'); assert.equal(init?.redirect, 'error');
    return Response.json(settings.artifact ?? { text: 'Fixture transcript', model: 'fixture-real-model', audio_duration_ms: 500, languages: ['en'] });
  };
  return { calls, fetch };
}

test('actual TanStack activity returns durable identity and real artifact fields without invented timings', async () => {
  const f = fixture();
  const result = await generateTranscription({ adapter: createGiggyTranscription({ apiKey: KEY, fetch: f.fetch }), audio: wav(), threadId: 'offline-test', debug: false });
  assert.deepEqual(result, { id: ID, model: 'fixture-real-model', text: 'Fixture transcript', duration: 0.5, language: 'en' });
  assert.equal(f.calls.length, 3);
  const admission = f.calls[0]!;
  assert.equal(new URL(admission.url).searchParams.get('mode'), 'batch');
  assert.match(new URL(admission.url).searchParams.get('client_request_id')!, /^[0-9a-f-]{36}$/);
  assert.equal(admission.init?.method, 'POST');
  assert.equal(new Headers(admission.init?.headers).get('xi-api-key'), KEY);
  assert.equal(admission.init?.redirect, 'error');
  const streamed = fixture();
  const chunks = [];
  for await (const chunk of generateTranscription({ adapter: createGiggyTranscription({ apiKey: KEY, fetch: streamed.fetch }), audio: wav(), threadId: 'offline-stream-test', debug: false, stream: true })) {
    if (chunk.type === 'RUN_STARTED') assert.equal(streamed.calls.length, 0);
    chunks.push(chunk);
  }
  assert.equal(streamed.calls.length, 3);
  assert.deepEqual(chunks.map((chunk) => chunk.type), ['RUN_STARTED', 'CUSTOM', 'RUN_FINISHED']);
  const completed = chunks.find((chunk) => chunk.type === 'CUSTOM' && chunk.name === 'generation:result');
  assert.ok(completed && 'value' in completed);
  assert.deepEqual(completed.value, result);

});

test('accepts all declared recording representations and propagates explicit request identity/language', async () => {
  for (const audio of [wav(), new Blob([wav()]), new File([wav()], 'recording.wav'), Buffer.from(wav()).toString('base64')]) {
    const f = fixture();
    await createGiggyTranscription({ apiKey: KEY, fetch: f.fetch }).transcribe(options({ audio, language: 'en', modelOptions: { clientRequestId: ID } }));
    const q = new URL(f.calls[0]!.url).searchParams;
    assert.equal(q.get('client_request_id'), ID); assert.equal(q.get('language'), 'en');
    assert.deepEqual(new Uint8Array(f.calls[0]!.init!.body as ArrayBuffer), new Uint8Array(wav()));
  }
});

test('all terminal states stop after one upload and one lookup without reading an artifact', async () => {
  for (const status of ['failed', 'cancelled', 'admission_failed']) {
    const f = fixture({ status });
    await assert.rejects(createGiggyTranscription({ apiKey: KEY, fetch: f.fetch }).transcribe(options()), new RegExp('ended with status ' + status));
    assert.equal(f.calls.length, 2);
  }
});

test('enforces the 0.5 second and 12 hour recording limits', async () => {
  const accepted = fixture();
  await createGiggyTranscription({ apiKey: KEY, fetch: accepted.fetch }).transcribe(options({ audio: wav(48000002) }));
  assert.equal(accepted.calls.length, 3);
  for (const size of [15998, 1382400002]) {
    const rejected = fixture();
    await assert.rejects(createGiggyTranscription({ apiKey: KEY, fetch: rejected.fetch }).transcribe(options({ audio: wav(size) })), /0\.5 seconds–12 hours/);
    assert.equal(rejected.calls.length, 0);
  }
});

test('rejects unsupported options and invalid recording input before admission', async () => {
  const wrongRate = wav(); new DataView(wrongRate).setUint32(24, 48000, true);
  const oddData = wav(); new DataView(oddData).setUint32(40, 15999, true);
  const badChunk = wav(); new DataView(badChunk).setUint32(40, 999999, true);
  for (const input of [
    { prompt: 'unsupported' }, { responseFormat: 'srt' }, { language: '' },
    { modelOptions: { mode: 'fast' } }, { modelOptions: { clientRequestId: 'invalid' } },
    { audio: 'https://example.com/audio.wav' }, { audio: new ArrayBuffer(10) },
    { audio: wrongRate }, { audio: oddData }, { audio: badChunk }, { model: 'other-model' },
  ]) {
    const f = fixture();
    await assert.rejects(createGiggyTranscription({ apiKey: KEY, fetch: f.fetch }).transcribe(options(input as Partial<Options>)));
    assert.equal(f.calls.length, 0);
  }
});

test('does not replay rejected or ambiguous admissions', async () => {
  const f = fixture({ responseCode: 503 });
  await assert.rejects(createGiggyTranscription({ apiKey: KEY, fetch: f.fetch }).transcribe(options()), /HTTP 503/);
  assert.equal(f.calls.length, 1);
  let calls = 0;
  const adapter = createGiggyTranscription({ apiKey: KEY, fetch: async () => { calls++; throw new Error('fixture transport lost'); } });
  await assert.rejects(adapter.transcribe(options()), /fixture transport lost/); assert.equal(calls, 1);
});

test('rejects identity changes, unknown states, and absent required artifact metadata', async () => {
  for (const setting of [{ changedId: true }, { status: 'unknown' }, { artifact: { text: 'no model' } }, { artifact: { model: 'fixture-model' } }, { artifact: { text: 'x', model: 'fixture-model', audio_duration_ms: -1 } }]) {
    const f = fixture(setting);
    await assert.rejects(createGiggyTranscription({ apiKey: KEY, fetch: f.fetch }).transcribe(options()));
    assert.ok(f.calls.length <= 3);
  }
});

test('does not infer language, duration, words or speaker information when absent', async () => {
  const f = fixture({ artifact: { text: '', model: 'fixture-model', languages: ['en', 'fr'] } });
  const result = await createGiggyTranscription({ apiKey: KEY, fetch: f.fetch }).transcribe(options());
  assert.deepEqual(result, { id: ID, model: 'fixture-model', text: '' });
});

test('caller cancellation before admission and during polling is forwarded without reupload', async () => {
  const before = AbortSignal.abort(new Error('caller cancelled'));
  const f = fixture();
  await assert.rejects(createGiggyTranscription({ apiKey: KEY, fetch: f.fetch }).transcribe(options({ abortSignal: before })), /caller cancelled/);
  assert.equal(f.calls.length, 0);
  const controller = new AbortController(), during = fixture({ status: 'processing' });
  const promise = createGiggyTranscription({ apiKey: KEY, fetch: async (input, init) => {
    const result = await during.fetch(input, init);
    if (String(input).includes('/generations/')) controller.abort(new Error('caller stopped'));
    return result;
  } }).transcribe(options({ abortSignal: controller.signal }));
  await assert.rejects(promise, /caller stopped/); assert.equal(during.calls.length, 2);
});

test('deadline preserves generation identity and makes no automatic resubmission', async () => {
  const f = fixture({ status: 'queued' });
  await assert.rejects(createGiggyTranscription({ apiKey: KEY, fetch: f.fetch, timeoutMs: 30, pollIntervalMs: 50 }).transcribe(options()), /00000000-0000-4000-8000-000000000001 timed out/);
  assert.equal(f.calls.filter(c => c.init?.method === 'POST').length, 1);
});

test('rejects signed result redirects, credentials and malformed admission metadata', async () => {
  for (const artifactUrl of ['http://artifact.example/result', 'https://user:password@artifact.example/result']) {
    let count = 0;
    const adapter = createGiggyTranscription({ apiKey: KEY, fetch: async () => {
      count++;
      return count === 1 ? Response.json({ generation: { generation_uuid: ID } }, { status: 202 }) : Response.json({ generation: { generation_uuid: ID, status: 'completed', result: { url: artifactUrl } } });
    } });
    await assert.rejects(adapter.transcribe(options()), /Invalid signed/); assert.equal(count, 2);
  }
  let calls = 0;
  const adapter = createGiggyTranscription({ apiKey: KEY, fetch: async () => { calls++; return Response.json({}, { status: 202 }); } });
  await assert.rejects(adapter.transcribe(options()), /valid generation UUID/); assert.equal(calls, 1);
});

test('configuration errors fail synchronously', () => {
  assert.throws(() => createGiggyTranscription({ apiKey: '' }), /apiKey/);
  assert.throws(() => createGiggyTranscription({ apiKey: KEY, timeoutMs: 0 }), /timeoutMs/);
  assert.doesNotThrow(() => createGiggyTranscription({ apiKey: KEY, timeoutMs: 43200000 }));
  assert.throws(() => createGiggyTranscription({ apiKey: KEY, timeoutMs: 43200001 }), /timeoutMs/);
  assert.throws(() => createGiggyTranscription({ apiKey: KEY, pollIntervalMs: 0 }), /pollIntervalMs/);
});

test('polls a queued generation through completion without another admission', async () => {
  const f = fixture();
  let statusReads = 0;
  const adapter = createGiggyTranscription({ apiKey: KEY, pollIntervalMs: 50, fetch: async (input, init) => {
    if (String(input).includes('/generations/') && statusReads++ === 0) {
      f.calls.push({ url: String(input), init });
      return Response.json({ generation: { generation_uuid: ID, status: 'processing' } });
    }
    return f.fetch(input, init);
  } });
  assert.equal((await adapter.transcribe(options())).id, ID);
  assert.equal(f.calls.filter(c => c.init?.method === 'POST').length, 1);
  assert.equal(f.calls.length, 4);
});

test('result download failures do not retry or log transcript, key or signed URL', async () => {
  const messages: unknown[] = [];
  const observedLogger = { request: (...args: unknown[]) => messages.push(args), errors: (...args: unknown[]) => messages.push(args) } as unknown as Options['logger'];
  const f = fixture();
  const adapter = createGiggyTranscription({ apiKey: KEY, fetch: async (input, init) => {
    if (String(input).startsWith('https://artifact.example/')) {
      f.calls.push({ url: String(input), init });
      assert.equal(new Headers(init?.headers).has('xi-api-key'), false);
      return new Response('private body must not be logged', { status: 403 });
    }
    return f.fetch(input, init);
  } });
  await assert.rejects(adapter.transcribe(options({ logger: observedLogger })), /download returned HTTP 403/);
  assert.equal(f.calls.length, 3);
  assert.doesNotMatch(JSON.stringify(messages), /offline-fixture-key|signature=|artifact\.example|private body/);
});
