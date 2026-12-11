import './config/ffmpeg.js'; // MUST BE FIRST: registers the bundled ffmpeg/ffprobe
import http from 'http';
import { createApp } from './app.js';

const listen = (server, port) =>
  new Promise((resolve, reject) => {
    const onError = (err) => reject(err);
    server.once('error', onError);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', onError);
      resolve(server.address().port);
    });
  });

/**
 * Starts the local API/UI server on loopback.
 * Tries `preferredPort` first (so the origin, and the browser storage tied to
 * it, is stable across launches) and falls back to any free port.
 * @returns {Promise<{ server: http.Server, port: number }>}
 */
export const startLocalServer = async ({ appToken, staticDir, preferredPort = 0 }) => {
  const server = http.createServer();
  // Transcription and export requests can legitimately run for many minutes.
  server.requestTimeout = 0;

  let port;
  try {
    port = await listen(server, preferredPort);
  } catch (err) {
    if (err.code !== 'EADDRINUSE' || preferredPort === 0) throw err;
    port = await listen(server, 0);
  }

  server.on('request', createApp({ appToken, port, staticDir }));
  return { server, port };
};
