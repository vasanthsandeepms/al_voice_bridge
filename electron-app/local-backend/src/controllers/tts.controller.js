import { buildFinalAudio } from "../services/audioAssembler.service.js";
import { sanitizeSubtitles, clampNumber } from "../utils/sanitizeText.js";
import { deriveJobId } from "../utils/safePath.js";
import { serverRequest, ServerError, bearerFrom } from "../config/server.js";

export const generateFinalAudio = async (req, res) => {
  try {
    const { subtitles, language, videoFile, voiceName, ssmlGender } = req.body;
    // Bounded: flows into generateSilence() -> ffmpeg "-t <seconds>" for the
    // trailing pad, so an unbounded value is a large-file / long-render DoS.
    const videoDuration = clampNumber(req.body.videoDuration, { fallback: 0, min: 0, max: 86400 });

    if (!language || typeof language !== "string" || !/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(language)) {
      return res.status(400).json({ error: "Valid language code required" });
    }
    if (!videoFile) {
      return res.status(400).json({ error: "videoFile required for job tracking" });
    }

    let safeSubtitles, jobId;
    try {
      safeSubtitles = sanitizeSubtitles(subtitles);
      // Job id is the stem of the real uploads/ entry, chosen by
      // indirection — nothing request-derived reaches the filesystem paths
      // built from it downstream.
      jobId = deriveJobId("uploads", videoFile);
    } catch (e) {
      return res.status(400).json({ error: "Invalid request" });
    }

    // Rent one Google TTS key from the server for the whole job and return it
    // to the pool afterwards, so the key pool can balance across users.
    const token = bearerFrom(req);
    const lease = await serverRequest("/api/broker/acquire", { token });
    let audioPath;
    try {
      audioPath = await buildFinalAudio(
        safeSubtitles,
        videoDuration,
        language,
        jobId,
        { ...(voiceName ? { voiceName, ssmlGender } : {}), apiKey: lease.keyValue }
      );
    } finally {
      serverRequest("/api/broker/release", { token, body: { keyId: lease.keyId } })
        .catch((e) => console.error("[TTS] Failed to release key:", e.message));
    }

    // Return relative path only
    const relativePath = audioPath.replace(/\\/g, '/').split('/').slice(-2).join('/');

    res.json({
      status: true,
      audioFile: relativePath
    });
  } catch (err) {
    console.error("[TTS]", err.message);
    const status = err instanceof ServerError ? err.status : 500;
    res.status(status).json({ error: status === 500 ? "TTS generation failed" : err.message });
  }
};

export const getAvailableVoices = async (req, res) => {
  try {
    const { TTS_LANG_MAP } = await import("../config/ttsLanguages.js");
    res.json({ status: true, languages: TTS_LANG_MAP });
  } catch (err) {
    res.status(500).json({ status: false, error: "Failed to fetch voices" });
  }
};
