'use strict';

const nock = require('nock');
const { createAppTester } = require('zapier-platform-core');
const app = require('../index');
const tester = createAppTester(app);
const generateSpeech = require('../creates/generateSpeech').operation.perform;

function sampleWav() {
  const audio = Buffer.alloc(44 + 16000);
  audio.write('RIFF', 0, 'ascii');
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.write('WAVEfmt ', 8, 'ascii');
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(16000, 24);
  audio.writeUInt32LE(32000, 28);
  audio.writeUInt16LE(2, 32);
  audio.writeUInt16LE(16, 34);
  audio.write('data', 36, 'ascii');
  audio.writeUInt32LE(16000, 40);
  return audio;
}

describe('Giggy Zapier actions', () => {
  const apiKey = 'giggy_sk_unit_test';
  const bundle = (inputData) => ({ authData: { api_key: apiKey }, inputData });
  afterEach(() => nock.cleanAll());

  test('submits raw WAV once and preserves 202 as queued admission', async () => {
    const audio = sampleWav();
    const source = nock('https://recordings.example').get('/sample.wav').reply(200, audio, { 'content-type': 'audio/wav' });
    const submit = nock('https://api.giggy.ai', { reqheaders: { 'xi-api-key': apiKey, 'content-type': 'audio/wav' } })
      .post('/v1/audio/transcriptions?mode=batch')
      .reply(202, { generation: { generation_uuid: '00000000-0000-4000-8000-000000000000', status: 'queued' } });
    const result = await tester(app.creates.submit_transcription.operation.perform, bundle({ audio_file: 'https://recordings.example/sample.wav' }));
    expect(result.status).toBe('queued');
    expect(source.isDone()).toBe(true);
    expect(submit.isDone()).toBe(true);
  });

  test('returns synthesized audio as a Zapier file object', async () => {
    let requestOptions;
    let downloadOptions;
    const result = await generateSpeech({
      request: async (options) => {
        if (options.method === 'POST') {
          requestOptions = options;
          return { status: 303, getHeader: () => 'https://artifact.example/speech.mp3' };
        }
        downloadOptions = options;
        return { status: 200, headers: { 'content-type': 'audio/mpeg; charset=binary' }, buffer: async () => Buffer.from([0x49, 0x44, 0x33, 0x04]) };
      },
      stashFile: async (bytes, length, filename, contentType) => ({ url: 'https://zapier-files.example/audio', length, filename, contentType }),
      errors: { Error: class extends Error {} },
    }, bundle({
      text: 'hello', voice_id: 'voice-uuid', mode: 'batch', request_id: '00000000-0000-4000-8000-000000000001',
    }));
    expect(requestOptions.headers['xi-api-key']).toBe(apiKey);
    expect(downloadOptions).toEqual({ url: 'https://artifact.example/speech.mp3', method: 'GET', raw: true });
    expect(result.file.url).toBe('https://zapier-files.example/audio');
  });

  test('downloads the MP3 from the 303 without the API key', async () => {
    nock('https://api.giggy.ai', { reqheaders: { 'xi-api-key': apiKey } })
      .post('/v1/text-to-speech').reply(303, '', { location: 'https://artifact.example/speech.mp3' });
    const download = nock('https://artifact.example', { badheaders: ['xi-api-key', 'authorization'] })
      .get('/speech.mp3').reply(200, Buffer.from([0x49, 0x44, 0x33, 0x04]), { 'content-type': 'audio/mpeg' });
    const result = await tester((z, input) => generateSpeech({ request: z.request, errors: z.errors, stashFile: async () => 'stashed' }, input),
      bundle({ text: 'hello', voice_id: 'voice-uuid', mode: 'batch', request_id: 'stable-request' }));
    expect(download.isDone()).toBe(true);
    expect(result.byte_length).toBe(4);
  });

  test('rejects JSON returned with HTTP 200 instead of MP3', async () => {
    await expect(generateSpeech({
      request: async (options) => options.method === 'POST' ? ({ status: 303, getHeader: () => 'https://artifact.example/speech.mp3' }) : ({ status: 200, headers: { 'content-type': 'application/json' }, buffer: async () => Buffer.from('{"error":"not audio"}') }),
      errors: { Error: class extends Error {} },
    }, bundle({ text: 'hello', voice_id: 'voice-uuid', mode: 'batch', request_id: 'stable-request' })))
      .rejects.toThrow('Giggy did not return MP3 audio.');
  });

  test('rejects empty MP3 response', async () => {
    await expect(generateSpeech({
      request: async (options) => options.method === 'POST' ? ({ status: 303, getHeader: () => 'https://artifact.example/speech.mp3' }) : ({ status: 200, headers: { 'content-type': 'audio/mpeg' }, buffer: async () => Buffer.alloc(0) }),
      errors: { Error: class extends Error {} },
    }, bundle({ text: 'hello', voice_id: 'voice-uuid', mode: 'batch', request_id: 'stable-request' })))
      .rejects.toThrow('Giggy returned empty MP3 audio.');
  });

  test('authenticates against /v1/voices and returns key_hint for connectionLabel', async () => {
    const authScope = nock('https://api.giggy.ai', { reqheaders: { authorization: `Bearer ${apiKey}` } })
      .get('/v1/voices')
      .query({ limit: '1' })
      .reply(200, { voices: [{ voice_id: 'v-1', name: 'Ava' }] });
    const result = await tester(app.authentication.test, bundle({}));
    expect(result).toEqual({ status: 'connected', key_hint: '...test' });
    expect(authScope.isDone()).toBe(true);
  });

  test('lists voices for the dynamic voice_id dropdown', async () => {
    const voicesScope = nock('https://api.giggy.ai', { reqheaders: { authorization: `Bearer ${apiKey}` } })
      .get('/v1/voices')
      .query({ offset: '0', limit: '50' })
      .reply(200, { voices: [{ voice_id: 'v-1', name: 'Ava', language: 'en' }, { voice_id: 'v-2', name: 'Parsa' }] });
    const result = await tester(app.triggers.list_voices.operation.perform, bundle({}));
    expect(result).toEqual([
      { id: 'v-1', name: 'Ava (en)' },
      { id: 'v-2', name: 'Parsa' },
    ]);
    expect(voicesScope.isDone()).toBe(true);
  });

  test('fetches signed transcript without forwarding the Giggy key', async () => {
    nock('https://api.giggy.ai', { reqheaders: { 'xi-api-key': apiKey } })
      .get('/v1/generations/00000000-0000-4000-8000-000000000000')
      .reply(200, { generation: { generation_uuid: '00000000-0000-4000-8000-000000000000', status: 'completed', result: { url: 'https://artifact.example/result.json?sig=private' } } });
    const artifact = nock('https://artifact.example', { badheaders: ['xi-api-key', 'authorization'] }).get('/result.json').query({ sig: 'private' }).reply(200, { text: 'hello world' });
    const result = await tester(app.searches.get_transcription.operation.perform, bundle({ generation_uuid: '00000000-0000-4000-8000-000000000000' }));
    expect(result[0].text).toBe('hello world');
    expect(artifact.isDone()).toBe(true);
  });
});
