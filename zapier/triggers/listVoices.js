'use strict';

const PAGE_SIZE = 50;

const perform = async (z, bundle) => {
  const offset = (bundle.meta?.page || 0) * PAGE_SIZE;
  const response = await z.request({
    url: 'https://api.giggy.ai/v1/voices',
    method: 'GET',
    params: { offset, limit: PAGE_SIZE },
    headers: { Authorization: `Bearer ${bundle.authData.api_key}` },
    skipThrowForStatus: true,
  });
  if (response.status < 200 || response.status >= 300) {
    throw new z.errors.Error(`Giggy voices lookup failed with HTTP ${response.status}.`, 'GiggyApiError', response.status);
  }
  const voices = Array.isArray(response.data?.voices) ? response.data.voices : [];
  return voices
    .filter((voice) => voice && voice.voice_id)
    .map((voice) => {
      const lang = voice.language || voice.locale;
      const label = voice.name ? (lang ? `${voice.name} (${lang})` : voice.name) : voice.voice_id;
      return { id: voice.voice_id, name: label };
    });
};

module.exports = {
  key: 'list_voices',
  noun: 'Voice',
  display: {
    label: 'List Voices',
    description: 'Lists available Giggy voices for dynamic dropdown selection.',
    hidden: true,
  },
  operation: {
    canPaginate: true,
    perform,
    sample: { id: '00000000-0000-4000-8000-000000000001', name: 'Sample Voice (en)' },
    outputFields: [
      { key: 'id', label: 'Voice ID' },
      { key: 'name', label: 'Voice Name' },
    ],
  },
};
