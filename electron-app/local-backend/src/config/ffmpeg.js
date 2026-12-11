import ffmpeg from 'fluent-ffmpeg';

// Binary locations are supplied by the Electron main process (bundled under
// resources/bin). Nothing here depends on a system-wide ffmpeg install.
export const FFMPEG_PATH = process.env.AL_FFMPEG;
export const FFPROBE_PATH = process.env.AL_FFPROBE;

if (!FFMPEG_PATH || !FFPROBE_PATH) {
  throw new Error('AL_FFMPEG and AL_FFPROBE must be set by the host application.');
}

ffmpeg.setFfmpegPath(FFMPEG_PATH);
ffmpeg.setFfprobePath(FFPROBE_PATH);
