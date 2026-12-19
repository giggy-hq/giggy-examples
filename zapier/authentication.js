'use strict';

module.exports = {
  type: 'custom',
  connectionLabel: 'Giggy Account',
  test: { url: 'https://api.giggy.ai/v1/voices', headers: { Authorization: 'Bearer {{bundle.authData.api_key}}' } },
  fields: [{ key: 'api_key', label: 'Giggy API key', type: 'string', required: true, secret: true, helpText: 'Find your API key in the [Giggy Developer Portal](https://giggy.ai/docs). Stored in Zapier credentials and sent only to api.giggy.ai.' }],
};
