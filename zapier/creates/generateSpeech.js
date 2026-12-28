'use strict';

const perform = async (z, bundle) => {
  if (!bundle.inputData.text?.trim() || !bundle.inputData.voice_id) throw new z.errors.Error('Text and a Giggy voice UUID are required.', 'InvalidInput', 400);
  const response = await z.request({
    url: 'https://api.giggy.ai/v1/text-to-speech',
    method: 'POST',
    headers: { 'xi-api-key': bundle.authData.api_key, 'content-type': 'application/json', 'idempotency-key': bundle.inputData.request_id },
    body: { text: bundle.inputData.text, voice_id: bundle.inputData.voice_id, model_id: 'giggyspeech', mode: bundle.inputData.mode || 'batch', output_format: 'mp3_24000_160' },
    raw: true,
    skipThrowForStatus: true,
    // The HTTP client would forward xi-api-key to the storage host if it followed the 303.
    redirect: 'manual',
  });
  if (response.status !== 303) {
    throw new z.errors.Error(
      `Giggy speech generation returned HTTP ${response.status}.`,
      'GiggyApiError',
      response.status,
    );
  }
  const audio = await z.request({ url: response.getHeader('location'), method: 'GET', raw: true });
  const contentType = (
    audio.getHeader?.('content-type') ||
    audio.headers?.get?.('content-type') ||
    audio.headers?.['content-type'] ||
    audio.headers?.['Content-Type'] ||
    ''
  ).split(';')[0].trim().toLowerCase();
  if (contentType !== 'audio/mpeg') {
    throw new z.errors.Error('Giggy did not return MP3 audio.', 'InvalidAudioResponse', 502);
  }
  const bytes = await audio.buffer();
  if (!bytes.length) throw new z.errors.Error('Giggy returned empty MP3 audio.', 'EmptyAudioResponse', 502);
  const audioFile = await z.stashFile(bytes, bytes.length, 'giggy-speech.mp3', 'audio/mpeg');
  return { file: audioFile, content_type: 'audio/mpeg', byte_length: bytes.length };
};

module.exports = {
  key: 'generate_speech',
  noun: 'Speech',
  display: { label: 'Generate Speech', description: 'Generates an MP3 speech file from text.' },
  operation: {
    inputFields: [
      { key: 'text', label: 'Text', required: true, type: 'text', helpText: 'Text to synthesize into MP3 speech.' },
      { key: 'voice_id', label: 'Voice', required: true, type: 'string', dynamic: 'list_voices.id.name', helpText: 'Select the voice to use for the speech, or enter a custom Giggy voice UUID.' },
      { key: 'mode', label: 'Mode', type: 'string', choices: { batch: 'Batch', fast: 'Fast' }, default: 'batch', helpText: 'Processing mode for synthesis. Batch costs the fewest credits; Fast has higher priority.' },
      { key: 'request_id', label: 'Idempotency Key', required: true, type: 'string', helpText: 'Unique value for this synthesis request. Do not repeat after an ambiguous timeout.' },
    ],
    perform,
    sample: { id: 'speech-sample', file: 'https://api.giggy.ai/sample.mp3', content_type: 'audio/mpeg', byte_length: 24576 },
    outputFields: [
      { key: 'file', label: 'Audio File' },
      { key: 'content_type', label: 'Content Type' },
      { key: 'byte_length', label: 'Byte Length', type: 'integer' },
    ],
  },
};
