import express from 'express';
import { extractAudioController } from '../controllers/audio.controller.js';

const router = express.Router();

router.post('/extract', extractAudioController);

export default router;
