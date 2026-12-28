# Giggy speech models for Vercel AI SDK

Provider implementing the current Vercel AI SDK SpeechModelV3 and TranscriptionModelV3 contracts. The model registration shape is:

    const giggy = createGiggy();
    const speechModel = giggy.speechModel('giggyspeech');
    const transcriptionModel = giggy.transcriptionModel('giggyspeech-stt');

The provider exposes only speech and transcription models. It does not expose text generation, LLM orchestration, tools, or agents.

## Install

```sh
npm install @giggy-ai/vercel-ai-sdk-provider
```

## Changes

0.1.2: Upgrade from 0.1.1 or earlier. Those versions sent your API key to the storage host that serves the finished MP3. This version downloads the MP3 without the key and accepts only HTTPS download URLs.

## Usage

Run in a server-side Node.js 22+ environment. Set GIGGY_API_KEY on the server; do not expose it through a browser bundle or NEXT_PUBLIC variable.

Speech uses Giggy's public TTS REST endpoint with Batch MP3 output, a Giggy voice UUID, and one request identity. For AI SDK calls, set maxRetries to 0 so transport errors do not resubmit work. The provider itself never retries.

Recorded transcription accepts only PCM16 mono 16 kHz WAV. It submits once with one UUID client_request_id, polls durable generation status until completed or a finite deadline, then downloads the signed transcript artifact without forwarding the API key. Configure timeoutMs and pollIntervalMs on createGiggy. On timeout, inspect the generation before taking another action; the upload is never repeated automatically.

Example with Vercel AI SDK core:

    import { generateSpeech, transcribe } from 'ai';
    import { createGiggy } from '@giggy-ai/vercel-ai-sdk-provider';

    const provider = createGiggy();
    const speech = await generateSpeech({
      model: provider.speechModel('giggyspeech'),
      text: 'Hello from Giggy',
      voice: process.env.GIGGY_VOICE_ID,
      maxRetries: 0,
    });
    const transcript = await transcribe({
      model: provider.transcriptionModel('giggyspeech-stt'),
      audio: wavBytes,
      maxRetries: 0,
    });

## Local checks

npm test runs mocked requests; npm run typecheck checks the current AI SDK provider interfaces. These checks do not call the live speech service or establish live-provider qualification.
