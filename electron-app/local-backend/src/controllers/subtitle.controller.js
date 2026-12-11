import fs from "fs";
import { generateSRT } from "../services/srt.service.js";
import SrtParser2 from "srt-parser-2";
import { resolveExistingFile, deriveOutputPath } from "../utils/safePath.js";
import { sanitizeSubtitles } from "../utils/sanitizeText.js";

const parser = new SrtParser2();

export const generateSubtitleController = async (req, res) => {
  try {
    const { audioFile } = req.body;
    if (!audioFile) {
      return res.status(400).json({ error: "audioFile required" });
    }

    let audioPath;
    try {
      audioPath = resolveExistingFile("outputs", audioFile);
    } catch (e) {
      return res.status(400).json({ error: "Invalid audioFile" });
    }

    const result = await generateSRT(audioPath);

    res.json({
      status: true,
      subtitles: result.subtitles
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "SRT generation failed" });
  }
};

export const saveEditedSubtitles = async (req, res) => {
  try {
    const { subtitles } = req.body;
    // The client identifies WHICH transcript to overwrite by naming the
    // already-generated audio file it belongs to; the .srt filename is then
    // derived server-side from the real directory entry (never from the
    // request), so there is no attacker-controlled path component.
    const audioFile = req.body.audioFile || req.body.filename;

    if (!audioFile) {
      return res.status(400).json({ error: "audioFile required" });
    }

    let outputPath;
    try {
      outputPath = deriveOutputPath("outputs", audioFile, "outputs", ".srt");
    } catch (e) {
      return res.status(400).json({ error: "Invalid audioFile" });
    }

    let safeSubtitles;
    try {
      safeSubtitles = sanitizeSubtitles(subtitles);
    } catch (e) {
      return res.status(400).json({ error: "Invalid subtitles" });
    }

    const srt = parser.toSrt(safeSubtitles);

    fs.writeFileSync(outputPath, srt);

    res.json({ status: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to save subtitles" });
  }
};
