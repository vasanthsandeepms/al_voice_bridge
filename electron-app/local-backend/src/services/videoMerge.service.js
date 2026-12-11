import fs from "fs";
import path from "path";
import ffmpeg from "fluent-ffmpeg";

export const progressMap = new Map();

export const mergeAudioWithVideo = (videoPath, audioPath, jobId, bgAudioPath = null, bgAudioVolume = 0.5, bgAudioFadeIn = 0, bgAudioFadeOut = 0, totalDuration = 0) => {
  return new Promise((resolve, reject) => {
    // Defence in depth: these all get string-interpolated into ffmpeg's
    // -filter_complex graph below, so never let a non-numeric value through
    // even if a future caller forgets to validate.
    const toNum = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
    bgAudioVolume = toNum(bgAudioVolume, 0.5);
    bgAudioFadeIn = toNum(bgAudioFadeIn, 0);
    bgAudioFadeOut = toNum(bgAudioFadeOut, 0);
    totalDuration = toNum(totalDuration, 0);

    const outputDir = path.resolve("outputs");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

    const outputVideoPath = path.join(outputDir, `${jobId}_final.mp4`);

    let command = ffmpeg().input(videoPath).input(audioPath);
    let outputOptions = [];

    // Optional: Third input for BGM
    if (bgAudioPath && fs.existsSync(bgAudioPath)) {
      command = command.input(bgAudioPath);
      
      // We need to know the duration for the fade out
      // However, we can use a filter trick or just pass it in if we have it.
      // For now, we apply fade in at 0, and fade out using a high 'st' if we don't know the exact end yet, 
      // but 'amix=duration=first' will truncate it. 
      // A better way is to probe the video duration first or use the first stream's duration in filter.
      
      let bgFilter = `[2:a]volume=${bgAudioVolume}`;
      if (bgAudioFadeIn > 0) {
        bgFilter += `,afade=t=in:st=0:d=${bgAudioFadeIn}`;
      }
      
      if (bgAudioFadeOut > 0 && totalDuration > bgAudioFadeOut) {
        const fadeOutStartTime = Math.max(0, totalDuration - bgAudioFadeOut);
        bgFilter += `,afade=t=out:st=${fadeOutStartTime.toFixed(2)}:d=${bgAudioFadeOut}`;
      }
      
      outputOptions.push(
        "-filter_complex", `${bgFilter}[bg];[1:a][bg]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
        "-map", "0:v:0",
        "-map", "[aout]",
        "-c:v", "copy",
        "-c:a", "aac",
        "-shortest"
      );
    } else {
      outputOptions.push(
        "-map", "0:v:0",
        "-map", "1:a:0",
        "-c:v", "copy",
        "-c:a", "aac",
        "-shortest"
      );
    }

    command
      .outputOptions(outputOptions)
      .on("start", (cmdLine) => {
        console.log(`[FFmpeg] Export started for ${jobId}`);
        progressMap.set(jobId, { status: "processing", percent: 0 });
      })
      .on("progress", (progress) => {
        // FFmpeg percent can be unreliable for complex filters, but let's try
        let percent = progress.percent || 0;
        
        // Better fallback if we have duration
        if (totalDuration > 0 && progress.timemark) {
           const [h, m, s] = progress.timemark.split(':').map(parseFloat);
           const currentSec = (h * 3600) + (m * 60) + s;
           percent = Math.min(99, (currentSec / totalDuration) * 100);
        }

        progressMap.set(jobId, { status: "processing", percent: Math.round(percent) });
      })
      .on("end", () => {
        console.log(`[FFmpeg] Export finished for ${jobId}`);
        progressMap.set(jobId, { status: "completed", percent: 100 });
        resolve(`outputs/${jobId}_final.mp4`);
      })
      .on("error", (err) => {
        // Log the full error server-side only. ffmpeg error messages can
        // contain absolute filesystem paths and command details, and this
        // progress map is readable by anyone who knows/guesses the jobId
        // via GET /api/video/progress/:jobId, so never forward err.message
        // to that public-facing payload.
        console.error(`[FFmpeg] Export failed for ${jobId}:`, err);
        progressMap.set(jobId, { status: "error", error: "Video export failed" });
        // Propagate a generic error only — the raw ffmpeg error can contain
        // absolute paths / command lines and must not reach any response.
        reject(new Error("Video export failed"));
      })
      .save(outputVideoPath);
  });
};
