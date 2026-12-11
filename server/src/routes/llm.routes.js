import { Router } from 'express';
import { translateSRTController } from '../controllers/llm.controller.js';

const router = Router();

router.post('/translate', translateSRTController);

export default router;
