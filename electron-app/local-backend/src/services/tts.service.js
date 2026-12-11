import fs from "fs";
import { TTS_LANG_MAP } from "../config/ttsLanguages.js";

const TTS_ENDPOINT = "https://texttospeech.googleapis.com/v1/text:synthesize";
const TTS_TIMEOUT_MS = 30_000;

/**
 * Call Google Cloud Text-to-Speech REST API and write output to an mp3 file.
 *
 * Uses the built-in fetch client over HTTPS only. `text` is placed in a JSON
 * request body via JSON.stringify (structured data, not markup) and sent to
 * a fixed Google endpoint — it is never reflected into an HTML response.
 *
 * @param {string} text - Text to synthesize.
 * @param {string} langCode - Language code (e.g., "hi", "ta").
 * @param {string} outputPath - Absolute path where the .mp3 should be saved.
 * @param {object} options - Optional overrides for voice (name, gender).
 */
export const generateTTS = async (text, langCode, outputPath, options = {}) => {
  // The key is leased from the AL VoiceBridge server per job (see
  // tts.controller.js); it is never stored on disk or bundled in the app.
  const API_KEY = options.apiKey?.trim();
  if (!API_KEY) {
    throw new Error("No TTS key available");
  }

  const voiceConfig = TTS_LANG_MAP[langCode];
  if (!voiceConfig) {
    throw new Error(`Unsupported TTS language: ${langCode}`);
  }

  const requestBody = {
    input: { text: String(text ?? "") },
    voice: {
      languageCode: options.languageCode || voiceConfig.languageCode,
      name: options.voiceName || voiceConfig.voiceName,
      ssmlGender: options.ssmlGender || voiceConfig.ssmlGender,
    },
    audioConfig: { audioEncoding: "MP3", speakingRate: 1.0, pitch: 0.0 },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);

  let parsed;
  try {
    const response = await fetch(TTS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Credential travels as a header, never in the URL/query string.
        "X-Goog-Api-Key": API_KEY,
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });
    parsed = await response.json();
  } catch (e) {
    throw new Error("Google TTS request error: " + e.message);
  } finally {
    clearTimeout(timer);
  }

  if (parsed.error) {
    throw new Error(`Google TTS API error ${parsed.error.code}: ${parsed.error.message}`);
  }
  if (!parsed.audioContent) {
    throw new Error("Google TTS returned no audioContent");
  }

  fs.writeFileSync(outputPath, Buffer.from(parsed.audioContent, "base64"));
};
