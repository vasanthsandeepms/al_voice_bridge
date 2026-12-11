import { serverRequest, ServerError, bearerFrom } from "../config/server.js";
import { sanitizeSubtitles } from "../utils/sanitizeText.js";

// The server translates with Ollama; batching here keeps each HTTP request
// short (a long video would otherwise hold one request open for minutes) and
// lets a failure surface after a bounded amount of work.
const BATCH_SIZE = 10;
const BATCH_TIMEOUT_MS = 180_000;

export const translateSRTController = async (req, res) => {
  try {
    const { subtitles, language } = req.body;

    if (!language || !subtitles) {
      return res.status(400).json({ error: "language and subtitles required" });
    }

    // Target language must be a short ISO-639-style code — allow-list by
    // shape so it can't carry a payload into the downstream prompt.
    if (typeof language !== "string" || !/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(language)) {
      return res.status(400).json({ error: "Invalid language code" });
    }

    let safeSubtitles;
    try {
      safeSubtitles = sanitizeSubtitles(subtitles);
    } catch (e) {
      return res.status(400).json({ error: "Invalid subtitles" });
    }

    const token = bearerFrom(req);
    const translated = [];
    for (let i = 0; i < safeSubtitles.length; i += BATCH_SIZE) {
      const batch = safeSubtitles.slice(i, i + BATCH_SIZE);
      const data = await serverRequest("/api/llm/translate", {
        token,
        body: { subtitles: batch, language },
        timeoutMs: BATCH_TIMEOUT_MS,
      });
      if (!Array.isArray(data.subtitles) || data.subtitles.length !== batch.length) {
        throw new Error("Unexpected translation response from server");
      }
      translated.push(...data.subtitles);
    }

    res.json({ status: true, subtitles: translated });
  } catch (err) {
    console.error("[Translate]", err.message);
    const status = err instanceof ServerError ? err.status : 500;
    res.status(status).json({ error: status === 500 ? "Translation failed" : err.message });
  }
};
