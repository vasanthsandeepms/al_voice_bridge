import http from 'http';
import https from 'https';
import { env } from '../config/env.js';

const { host: OLLAMA_HOST, port: OLLAMA_PORT, model: OLLAMA_MODEL } = env.ollama;
const BATCH_SIZE   = 10;
const OLLAMA_TIMEOUT_MS = 120_000;

// Language name map — helps the model understand the target language better
const LANG_NAMES = {
  hi: 'Hindi', ta: 'Tamil', te: 'Telugu', kn: 'Kannada', ml: 'Malayalam',
  mr: 'Marathi', gu: 'Gujarati', pa: 'Punjabi', bn: 'Bengali', or: 'Odia',
  ur: 'Urdu', as: 'Assamese', fr: 'French', de: 'German', es: 'Spanish',
  zh: 'Chinese', ja: 'Japanese', ar: 'Arabic', ru: 'Russian', pt: 'Portuguese',
};

export const isSupportedLanguage = (code) => Object.prototype.hasOwnProperty.call(LANG_NAMES, code);

/** Fire a single Ollama /api/generate request and return the response text. */
const ollamaGenerate = (prompt) =>
  new Promise((resolve, reject) => {
    const body = JSON.stringify({
      model: OLLAMA_MODEL,
      prompt,
      stream: false,
      options: { temperature: 0.1 },  // Low temp = more deterministic translation
    });

    const protocol = OLLAMA_PORT === 443 ? https : http;
    const req = protocol.request(
      {
        hostname: OLLAMA_HOST,
        port: OLLAMA_PORT,
        path: '/api/generate',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
        timeout: OLLAMA_TIMEOUT_MS,
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw);
            if (parsed.error) return reject(new Error(`Ollama error: ${parsed.error}`));
            resolve(parsed.response?.trim() || '');
          } catch (e) {
            reject(new Error('Failed to parse Ollama response: ' + e.message));
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('Ollama request timed out')));
    req.on('error', (e) => reject(new Error('Ollama connection error: ' + e.message)));
    req.write(body);
    req.end();
  });

/**
 * Translate a batch of plain-text strings in one Ollama call.
 * Returns the translated strings array in the same order.
 */
const translateBatch = async (texts, targetLang) => {
  const langName = LANG_NAMES[targetLang];

  // Numbered list so the model can return answers in order
  const numbered = texts.map((t, i) => `${i + 1}. ${t}`).join('\n');

  const prompt =
    `You are a professional subtitle translator. ` +
    `Translate each of the following numbered English subtitle lines to ${langName}. ` +
    `Return ONLY the translated lines in the SAME numbered format (1. ... 2. ... etc.). ` +
    `Do NOT add any explanation, notes, or extra text. Preserve punctuation and tone.\n\n` +
    `${numbered}`;

  const raw = await ollamaGenerate(prompt);

  // Parse "1. <text>\n2. <text>..." back into an array
  const lines = raw.split('\n').filter(l => /^\d+\.\s/.test(l.trim()));
  return texts.map((orig, i) => {
    const match = lines.find(l => l.startsWith(`${i + 1}.`));
    if (!match) return orig; // Fallback: keep original if parsing fails
    return match.replace(/^\d+\.\s*/, '').trim();
  });
};

/** Public API for Translating SRT JSON structures via Ollama */
export const translateSubtitlesWithOllama = async (subtitles, targetLang) => {
  console.log(`[Llama Translate] Translating ${subtitles.length} subtitles → ${targetLang}`);

  const results = [...subtitles];

  // Process in batches
  for (let i = 0; i < subtitles.length; i += BATCH_SIZE) {
    const batch = subtitles.slice(i, i + BATCH_SIZE);
    const texts = batch.map(s => s.originalText || s.text);

    const translated = await translateBatch(texts, targetLang);

    translated.forEach((t, j) => {
      results[i + j] = { ...subtitles[i + j], originalText: texts[j], text: t };
    });
  }

  console.log(`[Llama Translate] Done — ${results.length} subtitles translated.`);
  return results;
};
