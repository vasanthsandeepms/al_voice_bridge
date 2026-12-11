import { translateSubtitlesWithOllama, isSupportedLanguage } from '../services/llm.service.js';

// Bounds per request (the desktop client sends batches of 10). They stop an
// authenticated user from turning this endpoint into an unmetered LLM proxy.
const MAX_SUBTITLES_PER_REQUEST = 50;
const MAX_TEXT_LENGTH = 1000;

export const translateSRTController = async (req, res) => {
  try {
    const { subtitles, language } = req.body;

    if (typeof language !== 'string' || !isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported target language' });
    }
    if (!Array.isArray(subtitles) || subtitles.length === 0 || subtitles.length > MAX_SUBTITLES_PER_REQUEST) {
      return res.status(400).json({ error: `subtitles must be an array of 1-${MAX_SUBTITLES_PER_REQUEST} items` });
    }
    const valid = subtitles.every((s) => {
      const text = s && (s.originalText || s.text);
      return typeof text === 'string' && text.length <= MAX_TEXT_LENGTH;
    });
    if (!valid) {
      return res.status(400).json({ error: `each subtitle needs a text of at most ${MAX_TEXT_LENGTH} characters` });
    }

    const translated = await translateSubtitlesWithOllama(subtitles, language);

    res.json({
      status: true,
      subtitles: translated
    });
  } catch (err) {
    console.error('[LLM translation error]:', err);
    res.status(500).json({ error: "Translation failed on server side" });
  }
};
