import ffmpeg from "fluent-ffmpeg";
import { PassThrough } from "stream";

const BYTES_PER_SAMPLE = 2; // pcm_s16le
const SAMPLE_RATE = 8000;

/**
 * Decode an audio/video file to mono 16-bit PCM via ffmpeg and downsample it
 * into `samples` peak values (0..1) for a waveform visualization.
 */
export const getWaveformPeaks = (filePath, samples = 100) => {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const stream = new PassThrough();

    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("end", () => {
      try {
        resolve(computePeaks(Buffer.concat(chunks), samples));
      } catch (err) {
        reject(err);
      }
    });
    stream.on("error", reject);

    ffmpeg(filePath)
      .noVideo()
      .audioChannels(1)
      .audioFrequency(SAMPLE_RATE)
      .audioCodec("pcm_s16le")
      .format("s16le")
      .on("error", reject)
      .pipe(stream, { end: true });
  });
};

const computePeaks = (buffer, samples) => {
  const totalSamples = Math.floor(buffer.length / BYTES_PER_SAMPLE);
  if (totalSamples === 0) return new Array(samples).fill(0);

  const bucketSize = Math.max(1, Math.floor(totalSamples / samples));
  const peaks = [];

  for (let i = 0; i < samples; i++) {
    const start = i * bucketSize;
    const end = Math.min(totalSamples, start + bucketSize);
    let max = 0;
    for (let j = start; j < end; j++) {
      const abs = Math.abs(buffer.readInt16LE(j * BYTES_PER_SAMPLE));
      if (abs > max) max = abs;
    }
    peaks.push(+(max / 32768).toFixed(4));
  }
  return peaks;
};
