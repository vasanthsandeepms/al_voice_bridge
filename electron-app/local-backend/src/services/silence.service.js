import { spawn } from "child_process";
import fs from "fs";
import path from "path";

import { FFMPEG_PATH } from "../config/ffmpeg.js";

export const generateSilence = (duration, outputPath) => {
  return new Promise((resolve, reject) => {
    // Coerce to a bounded finite number: `duration` becomes ffmpeg's
    // "-t <seconds>" argument, and callers pass request-derived values.
    duration = Number(duration);
    if (!Number.isFinite(duration) || duration <= 0) return resolve();
    duration = Math.min(duration, 86400); // hard cap at 24h of silence

    // Ensure output directory exists
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const args = [
      "-f", "lavfi",
      "-i", "anullsrc=r=16000:cl=mono",
      "-t", duration.toString(),
      "-c:a", "pcm_s16le", // Force PCM WAV
      "-ar", "16000",
      "-ac", "1",
      "-y", // Overwrite output
      outputPath
    ];

    console.log(`[Silence] Generating ${duration}s silence at ${outputPath}`);

    const proc = spawn(FFMPEG_PATH, args);

    let stderr = "";

    proc.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    proc.on("close", (code) => {
      if (code === 0) {
        console.log(`[Silence] Success: ${outputPath}`);
        resolve();
      } else {
        const err = new Error(`FFmpeg exited with code ${code}: ${stderr}`);
        reject(err);
      }
    });

    proc.on("error", (err) => {
      reject(err);
    });
  });
};
