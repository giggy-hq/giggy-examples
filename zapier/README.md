# Giggy for Zapier

Local Zapier Platform CLI integration source for Giggy TTS and asynchronous recorded STT. Prepared for private development; not submitted or approved for Zapier's directory.

## Setup

Use Node.js 22+, then run npm install and npx zapier-platform validate from this directory. Supply a Giggy API key in Zapier's credential form during app testing. No key is included in source or sent to signed artifact URLs.

## Actions

- Generate Speech returns an MP3 file using Zapier's file stash.
- Submit Transcription accepts an HTTPS WAV file URL, submits once, and returns its generation UUID and queued status. It does not retry an ambiguous upload.
- Get Transcription returns pending or terminal status and fetches transcript JSON only after completed.

Batch is the default and costs the fewest credits; Fast has higher queue priority. HTTP 202 means accepted for processing, not completed. The signed result URL is fetched without API-key headers. Use a unique request ID for each TTS operation and a caller-supplied UUID for STT when needed.

Convert recordings to PCM16 mono 16 kHz WAV before submission. This integration does not create a polling loop.

## Local checks

npm test runs mocked Jest tests using the Zapier Platform app tester. npx zapier-platform validate checks app structure and npx zapier-platform test runs the full CLI checks. Marketplace review and approval are not verified.
