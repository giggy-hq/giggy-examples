# Giggy upstream ecosystem submissions

| Ecosystem | Artifact | Status | External URL | Verification |
| --- | --- | --- | --- | --- |
| LiveKit | Existing TTS example and native Python TTS/live STT contribution | Native PR open and unmerged; package unreleased | [PR 7659](https://github.com/livekit/agents/pull/7659) | Verified November 3, 2026. The earlier failed retrieval did not establish absence. The native contribution passed 121 offline tests; acceptance, package release and room/device qualification remain separate. The Node TTS candidate is private local source and does not provide Node STT. |
| Pipecat | Giggy-maintained TTS/live STT adapter | Published 0.3.3, registry checked November 3, 2026 | https://github.com/giggy-ai/pipecat-giggy | Python 3.11+, Pipecat 1.12.0. Install `pipecat-giggy==0.3.3`. Published-wheel/source inspection establishes the documented contract, not hardware or end-to-end qualification. Provider publication is separate from upstream inclusion. |
| Vapi | Custom TTS documentation | Not submitted | — | No verified contribution channel or authorized Vapi test call. |

Package/source status reviewed October 24, 2026; LiveKit PR remains open. No upstream acceptance is claimed. Follow the linked source/release instructions and distinguish offline tests, real API replay, live-room/call qualification and upstream acceptance. A CLA is a legal agreement for the human contributor to review and sign.

## Developer discovery documentation update — October 13, 2026

The existing SDK and examples READMEs now lead with STT as well as TTS, link each transcription workflow, and explain endpoint-specific OpenAI migration. This is documentation-only: no endpoint, request/response field, authentication, billing, SDK method or adapter implementation changes. Source changes and package-registry releases are separate; check the linked PR and release status. Repository summaries/topics and upstream listing acceptance are separate from source publication.

| Repository | Description | Additive discovery topics |
| --- | --- | --- |
| giggy-python | Official Python SDK for Giggy text-to-speech and speech-to-text APIs, including recording and short live microphone transcription. | speech-to-text, stt, asr, transcription |
| giggy-js | Official JavaScript and TypeScript SDK for Giggy text-to-speech and speech-to-text APIs, including recording and short live PCM transcription. | speech-to-text, stt, asr, transcription, typescript |
| giggy-examples | Runnable Python and JavaScript examples for Giggy STT and TTS APIs, recording transcription, live PCM and voice-framework integrations. | speech-to-text, stt, transcription, text-to-speech, voice-agents |
| pipecat-giggy | Giggy-maintained text-to-speech and live speech-to-text integration for Pipecat voice agents. | speech-to-text, stt, transcription, text-to-speech, pipecat |

The four descriptions and additive topics above were saved and verified in GitHub's repository metadata UI on October 13. Existing topics and website links were preserved; the Pipecat repository's previously empty website now links to the STT developer guide. Evidence is in the project's approved `z_temp_testing/developer-discovery-github-metadata.json` and repository screenshots. These metadata edits do not publish the local README changes or release packages.

Preserve existing relevant topics. Do not label all STT as OpenAI-compatible. OpenAI compatibility covers TTS. Recording STT uses raw WAV and asynchronous admission or cumulative SSE; current live STT uses one authenticated WebSocket, binary PCM and a final input acknowledgement.

## Prepared Pipecat listing description

**Title:** Giggy text-to-speech and live speech-to-text integration

Giggy maintains `pipecat-giggy` for streaming TTS and live STT on Pipecat 1.12.0. Published 0.3.1 uses the production WebSocket STT protocol; 0.2.0 retains its earlier transport. The pending-readiness/buffered-input fix from [PR 7](https://github.com/giggy-ai/pipecat-giggy/pull/7) is merged and published in 0.3.1. All 24 offline tests pass against source and the built wheel; broader benchmark and room/device qualification remain separate. TTS uses a Giggy voice UUID. STT accepts real PCM16 mono 16 kHz without a voice UUID. The source service includes endpoint detection and decode preparation; applications supply transport and upstream Pipecat VAD. Each source-adapter utterance is 0.5–30 seconds. Provisional text replaces earlier previews. Fenced final text can arrive before durable verification finishes: drain the lifecycle and surface verification failures. No automatic replay or fallback is used.

Resources: [package](https://pypi.org/project/pipecat-giggy/0.3.1/), [maintained source and examples](https://github.com/giggy-ai/pipecat-giggy), [STT setup](https://giggy.ai/docs/speech-api#api-stt-developer-path), [pricing](https://giggy.ai/pricing). TTS and live STT use credits; queued Batch is a separate, lower-cost recording API. No speaker diarization, word timestamps, guaranteed latency or native upstream acceptance is claimed. The recording replay exercises the live protocol and does not establish physical microphone or telephone qualification.

This text is prepared for maintainer review, not submitted. Recheck current contribution requirements and the existing adapter's verification receipts before submitting; do not create a second native provider implementation to obtain a listing.

## Remaining distribution work

- Pipecat: preserve the existing [TTS](https://docs.pipecat.ai/api-reference/server/services/tts/giggy) and [STT](https://docs.pipecat.ai/api-reference/server/services/stt/giggy) catalog pages, verified November 3, 2026. They describe the separately installed community-maintained adapter; do not submit a duplicate listing or claim core-package inclusion.
- LiveKit: continue PR 7659, which now includes native TTS and WebSocket STT. It remains unreleased. Offline protocol tests, real API replay, live-room/device qualification and upstream acceptance are separate evidence; do not claim a complete live-room pass.
- n8n: the [existing catalog entry](https://n8n.io/integrations/giggy/) explicitly identifies the node as verified on November 3, 2026 and advertises MP3 generation. Recorded STT Submit/Get source remains local and unreleased; existing verification does not establish released STT or runtime qualification. Preserve the existing entry and review any capability release separately.
- Vapi: limit the listing proposal to the existing custom TTS webhook. Do not advertise Giggy as a native Vapi STT provider.

## Discovery rollout and measurement

Local documentation now provides a task-based tool chooser in the existing Speech API guide, examples README and GitHub profile; SDK/adapter READMEs link back to it. Existing MCP listing descriptions and skill instructions now cover recorded STT alongside TTS. These edits require source publication; updated registry README content requires a separately authorised package release. No API/playground implementation or retry policy is changed.

Before promoting the LiveKit example for paid workloads, resolve or explicitly review its default retry risk recorded in the production audit. Browser/microphone, room and phone qualification remain separate gates. Maintain listing status here and in MCP submission notes; do not create duplicate provider implementations or treat pending approvals as accepted.

Use the [existing discovery benchmark](../discovery/README.md) and existing analytics for baseline/post-publication comparisons. No new analytics schema, automated schedule, outreach or external submission is introduced by this documentation pass.

No outreach, upstream PR submission, legal agreement, package release, runtime change or production deployment is included in this documentation update.

## Vercel AI SDK provider — November 3, 2026

Source is public in [vercel-ai-sdk](../vercel-ai-sdk/). Package @giggy-ai/vercel-ai-sdk-provider 0.1.0 was accepted by npm; verify registry availability before installing. It provides Batch MP3 speech and recorded WAV transcription, with six offline tests and compiled-package checks. Live provider qualification and Vercel catalog acceptance are separate; no live-microphone support is implied for this file-transcription adapter.
