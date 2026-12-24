'use strict';

const { version } = require('zapier-platform-core');
const authentication = require('./authentication');
const listVoices = require('./triggers/listVoices');
const generateSpeech = require('./creates/generateSpeech');
const submitTranscription = require('./creates/submitTranscription');
const getTranscription = require('./searches/getTranscription');

module.exports = {
  version: require('./package.json').version,
  platformVersion: version,
  flags: { cleanInputData: false },
  authentication,
  afterResponse: [(response) => {
    if (response.request?.headers) {
      delete response.request.headers['xi-api-key'];
      delete response.request.headers.authorization;
    }
    return response;
  }],
  triggers: { list_voices: listVoices },
  creates: { generate_speech: generateSpeech, submit_transcription: submitTranscription },
  searches: { get_transcription: getTranscription },
};
