import path from "path";
import fs from "fs";
import ffmpeg from "fluent-ffmpeg";

import { srtTimeToSeconds } from "../utils/time.js";
import { generateSilence } from "./silence.service.js";
import { generateTTS } from "./tts.service.js";
import { getAudioDuration, changeAudioSpeed } from "../utils/audio.js";
import { convertToStandardWav } from "../utils/audioFormat.js";
import { sanitizeFilename } from "../utils/safePath.js";

export const buildFinalAudio = async (subtitles, videoDuration, language, jobId, voiceOverride = null) => {
  // `jobId` is produced by the controller via deriveJobId() (the stem of a
  // real uploads/ directory entry, chosen by indirection). Re-assert the
  // shape here so the service is safe for any future caller too — a
  // separator/traversal sequence throws before any path is built.
  const safeJobId = sanitizeFilename(String(jobId));

  // Defence in depth: videoDuration reaches ffmpeg as "-t <seconds>" for the
  // trailing silence pad. The controller already bounds it; clamp again here
  // so the service is safe for any caller.
  const safeVideoDuration = Number.isFinite(Number(videoDuration))
    ? Math.max(0, Math.min(86400, Number(videoDuration)))
    : 0;
  const tempDir = path.resolve("temp", safeJobId);
  const outputDir = path.resolve("outputs");

  // Clean temp dir to prevent stale files (Crucial for iterative debugging)
  if (fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
  fs.mkdirSync(tempDir, { recursive: true });

  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  let timelineFiles = [];
  let cursor = 0; // Tracks the current time position of the assembled audio
  let index = 0;

  // ---------- BUILD TIMELINE ----------
  for (const s of subtitles) {
    const start = srtTimeToSeconds(s.startTime);
    const end = srtTimeToSeconds(s.endTime);
    const targetDuration = end - start;

    // Apply manual timing offset if present
    const timingOffset = s.timingOffset || 0;
    const beforeGap = s.beforeGap || 0;
    const afterGap = s.afterGap || 0;
    const playbackSpeed = s.playbackSpeed || s.speed || 1.0;

    const adjustedStart = Math.max(0, start + timingOffset);
    const adjustedEnd = end + timingOffset;

    console.log(`[Assembler] Subtitle Index ${index}: Start=${adjustedStart.toFixed(3)}s, End=${adjustedEnd.toFixed(3)}s, BeforeGap=${beforeGap.toFixed(2)}s, AfterGap=${afterGap.toFixed(2)}s, Speed=${playbackSpeed.toFixed(2)}x, Cursor=${cursor.toFixed(3)}s`);

    if (targetDuration <= 0) continue; // Skip invalid duration

    // 1. Fill gap to reach subtitle start time (if any)
    if (adjustedStart > cursor) {
      const gap = adjustedStart - cursor;
      console.log(`[Assembler] Found gap of ${gap.toFixed(3)}s. Generating silence...`);
      const gapPath = path.join(tempDir, `gap_${index}.wav`);
      await generateSilence(gap, gapPath);
      timelineFiles.push(gapPath);
      cursor += gap; // Now cursor == adjustedStart
    }

    // 2. Add BEFORE gap (user-defined silence before audio)
    if (beforeGap > 0) {
      console.log(`[Assembler] Adding before gap of ${beforeGap.toFixed(2)}s`);
      const beforeGapPath = path.join(tempDir, `before_gap_${index}.wav`);
      await generateSilence(beforeGap, beforeGapPath);
      timelineFiles.push(beforeGapPath);
      cursor += beforeGap;
    }

    // 3. Generate Raw TTS
    const rawTtsPath = path.join(tempDir, `tts_raw_${index}.mp3`);
    await generateTTS(s.text, language, rawTtsPath, voiceOverride || {});

    // 4. Convert to Standard WAV (16k, Mono)
    const stdTtsPath = path.join(tempDir, `tts_std_${index}.wav`);
    await convertToStandardWav(rawTtsPath, stdTtsPath);

    // 5. Measure TTS Duration
    let ttsDuration = 0;
    try {
      ttsDuration = await getAudioDuration(stdTtsPath);
    } catch (e) {
      console.error(`Error measuring TTS duration for index ${index}, assuming 0`, e);
    }

    // 6. Apply speed adjustment if specified
    let finalTtsPath = stdTtsPath;

    if (playbackSpeed !== 1.0) {
      console.log(`[Sync] Index ${index}: Applying speed adjustment ${playbackSpeed}x`);
      const speedAdjustedPath = path.join(tempDir, `tts_speed_${index}.wav`);
      const targetDuration = ttsDuration / playbackSpeed;
      await changeAudioSpeed(stdTtsPath, speedAdjustedPath, targetDuration);
      finalTtsPath = speedAdjustedPath;
      ttsDuration = await getAudioDuration(speedAdjustedPath);
    }

    // 7. Add TTS to timeline
    timelineFiles.push(finalTtsPath);
    cursor += ttsDuration;

    // 8. Add AFTER gap (user-defined silence after audio)
    if (afterGap > 0) {
      console.log(`[Assembler] Adding after gap of ${afterGap.toFixed(2)}s`);
      const afterGapPath = path.join(tempDir, `after_gap_${index}.wav`);
      await generateSilence(afterGap, afterGapPath);
      timelineFiles.push(afterGapPath);
      cursor += afterGap;
    }

    // 9. Padding logic: Only add padding if we haven't drifted past the subtitle end time
    if (cursor < adjustedEnd) {
      const padding = adjustedEnd - cursor;
      if (padding > 0.01) {
        console.log(`[Sync] Index ${index}: TTS finished early. Padding ${padding.toFixed(3)}s to reach end at ${adjustedEnd.toFixed(3)}s.`);
        const padPath = path.join(tempDir, `pad_${index}.wav`);
        await generateSilence(padding, padPath);
        timelineFiles.push(padPath);
        cursor = adjustedEnd; // Snap cursor to subtitle end
      }
    } else {
      console.log(`[Sync] Index ${index}: TTS + gaps duration caused drift. Cursor now at ${cursor.toFixed(3)}s (expected ${adjustedEnd.toFixed(3)}s).`);
    }

    index++;
  }

  // Trailing silence AFTER last subtitle
  if (cursor < safeVideoDuration) {
    const silencePath = path.join(tempDir, `silence_end.wav`);
    await generateSilence(safeVideoDuration - cursor, silencePath);
    timelineFiles.push(silencePath);
  }

  // ---------- CONCAT FILE ----------
  const listFilePath = path.join(tempDir, "list.txt");

  const fileLines = timelineFiles.map((file) => `file '${file.replace(/\\/g, "/")}'`);
  fs.writeFileSync(listFilePath, fileLines.join("\n"));

  console.log(`[Assembler] Created list.txt with ${timelineFiles.length} segments.`);

  const finalAudioPath = path.join(outputDir, `${safeJobId}_audio.wav`);

  // ---------- MERGE USING FFmpeg CONCAT DEMUXER ----------
  await new Promise((resolve, reject) => {
    ffmpeg()
      .input(listFilePath)
      .inputOptions([
        "-f", "concat",
        "-safe", "0"
      ])
      .outputOptions([
        "-c", "copy"
      ])
      .on("end", resolve)
      .on("error", reject)
      .save(finalAudioPath);
  });

  // ---------- COPY INDIVIDUAL TTS SEGMENTS TO OUTPUTS (for waveform display in Editor) ----------
  try {
    for (let i = 0; i < index; i++) {
      const stdPath = path.join(tempDir, `tts_std_${i}.wav`);
      const destPath = path.join(outputDir, `tts_std_${i}.wav`);
      if (fs.existsSync(stdPath)) {
        fs.copyFileSync(stdPath, destPath);
      }
    }
  } catch (err) {
    console.error(`[Assembler] Failed to copy TTS segments to outputs:`, err);
  }

  // ---------- CLEANUP TEMP DIRECTORY ----------
  try {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      console.log(`[Assembler] Cleaned up temporary directory: ${tempDir}`);
    }
  } catch (err) {
    console.error(`[Assembler] Failed to cleanup temp dir ${tempDir}:`, err);
  }

  return finalAudioPath;
};
