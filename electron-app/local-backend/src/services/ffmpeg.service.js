import ffmpeg from 'fluent-ffmpeg';
import path from 'path';
import fs from 'fs';

export const extractAudio = (videoPath, outputDir) => {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const outputAudioPath = path.join(
      outputDir,
      `${path.basename(videoPath, path.extname(videoPath))}.wav`
    );

    ffmpeg(videoPath)
      .noVideo()
      .audioCodec('pcm_s16le')   // best for speech recognition
      .audioChannels(1)
      .audioFrequency(16000)
      .format('wav')
      .on('end', () => resolve(outputAudioPath))
      .on('error', (err) => {
        // Log the raw ffmpeg error (which can contain absolute paths and
        // command lines) server-side only; propagate a generic message so
        // nothing system-specific can reach an HTTP response.
        console.error('[FFmpeg] extractAudio failed:', err);
        reject(new Error('Audio extraction failed'));
      })
      .save(outputAudioPath);
  });
};
