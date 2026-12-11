import ffmpeg from "fluent-ffmpeg";

/**
 * Convert any audio to standard format: PCM s16le, 16000Hz, Mono
 * @param {string} inputPath 
 * @param {string} outputPath 
 * @returns {Promise<void>}
 */
export const convertToStandardWav = (inputPath, outputPath) => {
    return new Promise((resolve, reject) => {
        ffmpeg(inputPath)
            .outputOptions([
                '-vn',                  // No video
                '-acodec', 'pcm_s16le', // PCM signed 16-bit little-endian
                '-ar', '16000',         // Sample rate 16kHz
                '-ac', '1',             // Mono (1 channel)
                '-f', 'wav'             // Force WAV format
            ])
            .on("end", () => resolve())
            .on("error", reject)
            .save(outputPath);
    });
};
