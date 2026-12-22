'use strict';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isPcm16Mono16KhzWav(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 44 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') return false;
  let offset = 12;
  let validFormat = false;
  let dataBytes = 0;
  while (offset + 8 <= bytes.length) {
    const name = bytes.toString('ascii', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + size > bytes.length) return false;
    if (name === 'fmt ' && size >= 16) validFormat = bytes.readUInt16LE(start) === 1 && bytes.readUInt16LE(start + 2) === 1 && bytes.readUInt32LE(start + 4) === 16000 && bytes.readUInt16LE(start + 14) === 16;
    if (name === 'data') dataBytes = size;
    offset = start + size + (size & 1);
  }
  return validFormat && dataBytes >= 16000;
}

const perform = async (z, bundle) => {
  const url = bundle.inputData.audio_file;
  if (!url || !/^https:\/\//i.test(url)) throw new z.errors.Error('Provide an HTTPS WAV file URL from a prior Zap step.', 'InvalidInput', 400);
  const downloaded = await z.request({ url, method: 'GET', raw: true });
  const audio = await downloaded.buffer();
  if (!isPcm16Mono16KhzWav(audio)) throw new z.errors.Error('The supplied audio must be at least 0.5 seconds of PCM16 mono 16 kHz WAV.', 'InvalidAudio', 400);
  const requestId = bundle.inputData.client_request_id;
  if (requestId && !UUID.test(requestId)) throw new z.errors.Error('client_request_id must be a UUID.', 'InvalidInput', 400);
  const query = new URLSearchParams({ mode: bundle.inputData.mode || 'batch' });
  if (bundle.inputData.language) query.set('language', bundle.inputData.language);
  if (requestId) query.set('client_request_id', requestId);
  const response = await z.request({
    url: 'https://api.giggy.ai/v1/audio/transcriptions?' + query.toString(),
    method: 'POST',
    headers: { 'xi-api-key': bundle.authData.api_key, 'content-type': 'audio/wav' },
    body: audio,
    raw: true,
    skipThrowForStatus: true,
  });
  if (response.status !== 202) throw new z.errors.Error('Giggy transcription admission returned HTTP ' + response.status + '.', 'GiggyApiError', response.status);
  const payload = await response.json();
  const generation = payload.generation || payload;
  if (!generation.generation_uuid) throw new z.errors.Error('Giggy admission response did not include a generation UUID.', 'GiggyProtocolError', 502);
  return { generation_uuid: generation.generation_uuid, status: generation.status || 'queued', mode: bundle.inputData.mode || 'batch' };
};

module.exports = {
  key: 'submit_transcription',
  noun: 'Transcription',
  display: { label: 'Submit Transcription', description: 'Submits a WAV recording for transcription and returns its generation ID.' },
  operation: {
    inputFields: [
      { key: 'audio_file', required: true, type: 'file', label: 'WAV Audio File', helpText: 'PCM16 mono 16 kHz WAV recording (at least 0.5 seconds) or HTTPS WAV file URL from a prior Zap step.' },
      { key: 'mode', label: 'Mode', type: 'string', choices: { batch: 'Batch', fast: 'Fast' }, default: 'batch', helpText: 'Processing mode for transcription. Batch costs the fewest credits; Fast has higher priority.' },
      { key: 'language', label: 'Language', type: 'string', required: false, helpText: 'Optional ISO language code (for example, en, es, or fr). Leave blank for automatic detection.' },
      { key: 'client_request_id', label: 'Client Request ID', type: 'string', required: false, helpText: 'Optional UUID request identity. It is not permission to retry an ambiguous upload.' },
    ],
    perform,
    sample: { generation_uuid: '00000000-0000-4000-8000-000000000000', status: 'queued' },
  },
};
