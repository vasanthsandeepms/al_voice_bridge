import path from 'path';
import { extractAudio } from '../services/ffmpeg.service.js';
import { resolveExistingFile } from '../utils/safePath.js';

export const extractAudioController = async (req, res) => {
  try {
    const { filename } = req.body;

    if (!filename) {
      return res.status(400).json({ error: 'filename required' });
    }

    let videoPath;
    try {
      videoPath = resolveExistingFile('uploads', filename);
    } catch (e) {
      return res.status(400).json({ error: 'Invalid filename' });
    }
    const outputDir = path.resolve('outputs');

    await extractAudio(videoPath, outputDir);

    // Report the output name built from the (already-validated, directory-
    // listing-derived) source stem rather than echoing a server-side
    // absolute path back to the client.
    const audioFile = `${path.basename(videoPath, path.extname(videoPath))}.wav`;

    res.json({ status: true, audioFile });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      status: false,
      error: 'Audio extraction failed'
    });
  }
};
