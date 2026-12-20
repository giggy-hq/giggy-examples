'use strict';

const test = async (z, bundle) => {
  const apiKey = bundle.authData.api_key;
  const response = await z.request({
    url: 'https://api.giggy.ai/v1/voices',
    method: 'GET',
    params: { limit: 1 },
    headers: { Authorization: `Bearer ${apiKey}` },
    skipThrowForStatus: true,
  });
  if (response.status === 401 || response.status === 403) {
    throw new z.errors.Error('Your Giggy API key is invalid or unauthorized.', 'AuthenticationError', response.status);
  }
  if (response.status < 200 || response.status >= 300) {
    throw new z.errors.Error(`Giggy authentication check failed with HTTP ${response.status}.`, 'GiggyApiError', response.status);
  }
  const suffix = apiKey && apiKey.length >= 4 ? `...${apiKey.slice(-4)}` : 'connected';
  return { status: 'connected', key_hint: suffix };
};

module.exports = {
  type: 'custom',
  connectionLabel: 'API Key ({{key_hint}})',
  test,
  fields: [{
    key: 'api_key',
    label: 'API Key',
    type: 'password',
    required: true,
    secret: true,
    helpText: 'Find your API key in the [Giggy Speech API Dashboard](https://giggy.ai/app/speech-api). Stored in Zapier credentials and sent only to api.giggy.ai.',
  }],
};
