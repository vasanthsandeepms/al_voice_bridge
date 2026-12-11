import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

import audioRoutes from './routes/audio.routes.js';
import uploadRoutes from './routes/upload.routes.js';
import subtitleRoutes from './routes/subtitle.routes.js';
import videoRoutes from './routes/video.routes.js';
import ttsRoutes from './routes/tts.routes.js';
import translateRoutes from './routes/translate.routes.js';
import videoMergeRoutes from './routes/videoMerge.routes.js';
import authRoutes from './routes/auth.routes.js';
import projectRoutes from './routes/project.routes.js';
import { requireAuth } from './middleware/auth.middleware.js';

const safeEqual = (a, b) => {
  const ba = Buffer.from(String(a ?? ''));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

// The Google Fonts stylesheet is the only third-party resource the UI loads.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');

/**
 * Local API + UI host for the desktop app.
 *
 * Runs on 127.0.0.1 only. Every request must present the per-launch app token
 * (injected by the Electron main process into requests from its own window)
 * and the exact loopback Host header, so neither other programs on the
 * machine nor web pages in a browser (including DNS-rebinding attacks) can
 * drive it.
 */
export const createApp = ({ appToken, port, staticDir }) => {
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    if (req.headers.host !== `127.0.0.1:${port}` || !safeEqual(req.headers['x-app-token'], appToken)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  // Working folders (relative to the per-user workspace = process cwd).
  for (const dir of ['uploads', 'outputs', 'temp']) fs.mkdirSync(path.resolve(dir), { recursive: true });
  app.use('/outputs', express.static(path.resolve('outputs')));
  app.use('/uploads', express.static(path.resolve('uploads')));

  // Sign-in is proxied to the cloud server; everything else needs a session.
  app.use('/api/auth', authRoutes);

  app.use('/api/audio', requireAuth, audioRoutes);
  app.use('/api/upload', requireAuth, uploadRoutes);
  app.use('/api/subtitles', requireAuth, subtitleRoutes);
  app.use('/api/video', requireAuth, videoRoutes);
  app.use('/api/tts', requireAuth, ttsRoutes);
  app.use('/api/translate', requireAuth, translateRoutes);
  app.use('/api/video', requireAuth, videoMergeRoutes);
  app.use('/api/projects', requireAuth, projectRoutes);

  // The built React app, with SPA fallback for client-side routes (/editor).
  app.use(express.static(staticDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(staticDir, 'index.html'));
  });

  app.use((err, req, res, next) => {
    console.error('[Local API]', err.message);
    res.status(err.status || 500).json({ error: err.status && err.status < 500 ? err.message : 'Internal error' });
  });

  return app;
};
