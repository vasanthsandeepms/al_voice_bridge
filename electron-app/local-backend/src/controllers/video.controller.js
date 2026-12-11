import { extractAudio } from "../services/ffmpeg.service.js";
import { generateSRT } from "../services/srt.service.js";
import { getWaveformPeaks } from "../utils/waveform.js";
import { progressMap } from "../services/videoMerge.service.js";
import { resolveExistingFile } from "../utils/safePath.js";
import { clampNumber } from "../utils/sanitizeText.js";

const ALLOWED_WAVEFORM_DIRS = new Set(["uploads", "outputs"]);
// Waveform resolution: the UI never asks for more than a few thousand
// points, and computePeaks() allocates/iterates once per sample, so an
// unbounded ?samples= value is a cheap CPU/memory DoS.
const MAX_WAVEFORM_SAMPLES = 2000;

export const processVideoController = async (req, res) => {
  try {
    const videoPath = req.file.path;

    // 1. Extract audio
    const audioPath = await extractAudio(videoPath, "outputs");

    // 2. Generate SRT
    const { subtitles } = await generateSRT(audioPath);

    console.log("Video processed, returning filename:", req.file.filename);

    res.json({
      status: true,
      subtitles,
      videoFile: req.file.filename // Return actual saved filename
    });
  } catch (err) {
    res.status(500).json({ error: "Video processing failed" });
  }
};

export const getWaveformController = async (req, res) => {
  try {
    const { filename, type = "uploads", samples = 100 } = req.query;
    if (!filename) return res.status(400).json({ error: "filename required" });

    if (!ALLOWED_WAVEFORM_DIRS.has(type)) {
      return res.status(400).json({ error: "Invalid type" });
    }

    let filePath;
    try {
      // Resolves by matching against the real directory listing; throws if
      // the file does not exist, so no separate existence check is needed.
      filePath = resolveExistingFile(type, filename);
    } catch (e) {
      return res.status(404).json({ error: "File not found" });
    }

    const safeSamples = clampNumber(samples, { fallback: 100, min: 1, max: MAX_WAVEFORM_SAMPLES });
    const peaks = await getWaveformPeaks(filePath, Math.floor(safeSamples));
    res.json({ status: true, peaks });
  } catch (err) {
    res.status(500).json({ error: "Waveform extraction failed" });
  }
};

export const getExportProgressController = async (req, res) => {
  const { jobId } = req.params;
  const progress = progressMap.get(jobId);
  
  if (!progress) {
    return res.status(404).json({ error: "Job not found" });
  }

  res.json({ status: true, progress });
};
