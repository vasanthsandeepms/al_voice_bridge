import ffmpeg from "fluent-ffmpeg";
import path from "path";
import fs from "fs";

/**
 * Get the duration of an audio file in seconds.
 * @param {string} filePath 
 * @returns {Promise<number>}
 */
export const getAudioDuration = (filePath) => {
    return new Promise((resolve, reject) => {
        ffmpeg.ffprobe(filePath, (err, metadata) => {
            if (err) return reject(err);
            if (metadata && metadata.format && metadata.format.duration) {
                resolve(metadata.format.duration);
            } else {
                reject(new Error("Could not determine audio duration"));
            }
        });
    });
};

/**
 * Change the speed of an audio file to match a target duration.
 * Uses the 'atempo' filter.
 * Note: atempo is limited to 0.5 to 2.0. If we need more, we might need multiple passes (simple impl for now).
 * @param {string} inputPath 
 * @param {string} outputPath 
 * @param {number} targetDuration 
 * @returns {Promise<string>}
 */
export const changeAudioSpeed = (inputPath, outputPath, targetDuration) => {
    return new Promise(async (resolve, reject) => {
        try {
            const currentDuration = await getAudioDuration(inputPath);

            // Calculate speed factor
            // current * (1/factor) = target => factor = current / target
            // Example: 10s audio, need 5s. factor = 2.0 (2x speed)
            let atempo = currentDuration / targetDuration;

            // Clamp atempo to FFmpeg limits (0.5 to 100, but realistic quality limits 0.5-2.0)
            // For simplicity in this v1, checking limits but letting it try.
            // If extreme stretch needed, might sound bad.
            if (atempo < 0.5) atempo = 0.5;
            if (atempo > 100.0) atempo = 100.0; // ffmpeg filter restriction

            ffmpeg(inputPath)
                .audioFilters(`atempo=${atempo}`)
                .outputOptions([
                    "-acodec", "pcm_s16le",
                    "-ar", "16000",
                    "-ac", "1"
                ])
                .output(outputPath)
                .on("end", () => resolve(outputPath))
                .on("error", reject)
                .save(outputPath);

        } catch (err) {
            reject(err);
        }
    });
};
