import { writeFile } from "node:fs/promises";

const API_BASE = "https://api.giggy.ai/v1";
const DEFAULT_VOICE_ID = "8e5194af-975b-59e0-896c-a1051df8a437"; // Linda Cooper, US female
const OUTPUT_FILE = "welcome.mp3";

async function synthesizeBatch({ text, voiceId, apiKey }) {
  const response = await fetch(`${API_BASE}/text-to-speech`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text,
      voice_id: voiceId,
      mode: "batch",
    }),
    // Never auto-follow 303 See Other with xi-api-key attached.
    redirect: "manual",
  });

  if (response.status === 303) {
    const signedUrl = response.headers.get("location");
    if (!signedUrl) {
      throw new Error("Received 303 See Other without a Location header.");
    }
    const audioResponse = await fetch(signedUrl);
    if (!audioResponse.ok) {
      throw new Error(`Failed to download audio (${audioResponse.status})`);
    }
    return Buffer.from(await audioResponse.arrayBuffer());
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Giggy TTS failed (${response.status}): ${errorText}`);
  }

  return Buffer.from(await response.arrayBuffer());
}

async function main() {
  const apiKey = process.env.GIGGY_API_KEY?.trim();
  if (!apiKey) {
    console.error("Set GIGGY_API_KEY before running this script.");
    process.exit(1);
  }

  const voiceId = process.env.GIGGY_VOICE_ID?.trim() || DEFAULT_VOICE_ID;
  const text =
    process.env.GIGGY_TEXT ||
    "Welcome to Giggy. This MP3 was generated in batch mode.";

  const audioBuffer = await synthesizeBatch({ text, voiceId, apiKey });
  await writeFile(OUTPUT_FILE, audioBuffer);
  console.log(`Saved ${audioBuffer.byteLength.toLocaleString()} bytes to ${OUTPUT_FILE}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
