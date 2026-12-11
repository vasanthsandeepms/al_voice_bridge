import { Router } from 'express';
import { getAvailableVoices } from '../controllers/tts.controller.js';

const router = Router();

router.get('/voices', getAvailableVoices);

export default router;
