import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import authRoutes from './auth.routes.js';
import llmRoutes from './llm.routes.js';
import ttsRoutes from './tts.routes.js';
import brokerRoutes from './broker.routes.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

const router = Router();

// Brute-force / abuse protection for sign-in and registration.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true, // only failed attempts count toward the limit
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again later.' },
});

router.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'Server is healthy' });
});

router.use('/auth', authLimiter, authRoutes);
router.use('/llm', requireAuth, llmRoutes);
router.use('/tts', requireAuth, ttsRoutes);
// Key broker hands out Google TTS keys to desktop clients, so it must be authenticated.
router.use('/broker', requireAuth, brokerRoutes);

export default router;
