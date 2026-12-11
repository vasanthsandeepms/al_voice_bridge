import { execFile } from "child_process";
import os from "os";
import path from "path";
import fs from "fs";
import SrtParser2 from "srt-parser-2";

const parser = new SrtParser2();

// Speech-to-text runs fully on this machine using whisper.cpp (the C++ port of
// OpenAI Whisper) with the multilingual "base" model. Both are bundled with
// the app; paths are supplied by the Electron main process.
const WHISPER_EXE = process.env.AL_WHISPER_EXE;
const WHISPER_MODEL = process.env.AL_WHISPER_MODEL;

const THREADS = Math.max(1, Math.min(8, os.cpus().length - 1));

export const generateSRT = (audioPath) => {
  return new Promise((resolve, reject) => {
    if (!WHISPER_EXE || !WHISPER_MODEL) {
      return reject(new Error("Whisper is not configured"));
    }

    const outputDir = path.dirname(audioPath);
    const baseName = path.basename(audioPath, path.extname(audioPath));
    const outPrefix = path.join(outputDir, baseName);
    const srtPath = `${outPrefix}.srt`;

    // execFile passes each argument directly to the process with no shell
    // interpretation, so a crafted audioPath cannot inject shell commands.
    const args = [
      "-m", WHISPER_MODEL,
      "-f", audioPath,
      "-osrt",
      "-of", outPrefix,
      "-l", "auto",
      "-t", String(THREADS),
      "-np", // no progress/log output, only results
    ];

    execFile(WHISPER_EXE, args, { windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (error) => {
      if (error) {
        console.error("Whisper error:", error);
        return reject(error);
      }

      if (!fs.existsSync(srtPath)) {
        return reject(new Error("SRT not generated"));
      }

      const srtContent = fs.readFileSync(srtPath, "utf-8");
      // whisper.cpp prefixes each line with a space.
      const subtitles = parser.fromSrt(srtContent).map((s) => ({ ...s, text: s.text.trim() }));

      resolve({ subtitles, srtPath });
    });
  });
};
