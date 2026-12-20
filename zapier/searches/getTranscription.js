'use strict';

const perform = async (z, bundle) => {
  const id = bundle.inputData.generation_uuid;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id || '')) throw new z.errors.Error('generation_uuid must be a UUID.', 'InvalidInput', 400);
  const response = await z.request({ url: 'https://api.giggy.ai/v1/generations/' + encodeURIComponent(id), method: 'GET', headers: { 'xi-api-key': bundle.authData.api_key }, skipThrowForStatus: true });
  if (response.status < 200 || response.status >= 300) throw new z.errors.Error('Generation lookup failed with HTTP ' + response.status + '.', 'GiggyApiError', response.status);
  const generation = response.data.generation || response.data;
  const result = { generation_uuid: generation.generation_uuid || id, status: generation.status };
  if (generation.status === 'completed') {
    const resultUrl = generation.result?.url;
    if (!resultUrl || new URL(resultUrl).protocol !== 'https:' || new URL(resultUrl).username || new URL(resultUrl).password) throw new z.errors.Error('Completed generation has no valid signed result URL.', 'GiggyProtocolError', 502);
    const artifact = await z.request({ url: resultUrl, method: 'GET', raw: true });
    const transcript = await artifact.json();
    result.text = transcript.text;
    result.language = transcript.language;
  } else if (generation.status === 'failed' || generation.status === 'cancelled') result.error = generation.error || generation.failure_reason || generation.status;
  return [result];
};

module.exports = {
  key: 'get_transcription',
  noun: 'Transcription',
  display: { label: 'Get Transcription', description: 'Finds the generation status and transcript of a transcription after durable completion.' },
  operation: {
    inputFields: [{ key: 'generation_uuid', label: 'Generation UUID', required: true, type: 'string', helpText: 'UUID returned by Submit Transcription.' }],
    perform,
    sample: { generation_uuid: '00000000-0000-4000-8000-000000000000', status: 'queued' },
  },
};
