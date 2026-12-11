import path from "path";
import { mergeAudioWithVideo } from "../services/videoMerge.service.js";
import { resolveExistingFile, deriveJobId } from "../utils/safePath.js";
import { clampNumber } from "../utils/sanitizeText.js";

export const mergeFinalVideoController = async (req, res) => {
  try {
    const { videoFile, bgAudioFile } = req.body;

    if (!videoFile) {
      return res.status(400).json({ error: "videoFile required" });
    }

    // These values are string-interpolated into ffmpeg's -filter_complex
    // graph and -t arguments downstream. Force them to bounded finite
    // numbers so a crafted value cannot inject extra filters/options or
    // request a pathologically long render.
    const bgAudioVolume = clampNumber(req.body.bgAudioVolume, { fallback: 0.5, min: 0, max: 10 });
    const bgAudioFadeIn = clampNumber(req.body.bgAudioFadeIn, { fallback: 0, min: 0, max: 3600 });
    const bgAudioFadeOut = clampNumber(req.body.bgAudioFadeOut, { fallback: 0, min: 0, max: 3600 });
    const videoDuration = clampNumber(req.body.videoDuration, { fallback: 0, min: 0, max: 86400 });

    let videoPath, jobId, bgAudioPath;
    try {
      videoPath = resolveExistingFile("uploads", videoFile);
      jobId = deriveJobId("uploads", videoFile); // stem from the real dir entry
      bgAudioPath = bgAudioFile ? resolveExistingFile("uploads", bgAudioFile) : null;
    } catch (e) {
      return res.status(400).json({ error: "Invalid filename" });
    }
    const audioPath = path.resolve("outputs", `${jobId}_audio.wav`);

    const finalVideo = await mergeAudioWithVideo(
      videoPath, 
      audioPath, 
      jobId, 
      bgAudioPath, 
      bgAudioVolume, 
      bgAudioFadeIn, 
      bgAudioFadeOut,
      videoDuration
    );

    res.json({
      status: true,
      finalVideo  // Already relative path from service
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Video merge failed" });
  }
};
