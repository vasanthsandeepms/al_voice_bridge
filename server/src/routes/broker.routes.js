import { Router } from 'express';
import { 
  acquireKeyController, 
  releaseKeyController 
} from '../controllers/tts.controller.js';

const router = Router();

/**
 * Key rental for desktop clients. Mounted behind requireAuth (see routes/index.js).
 * A valid user JWT is required; keys are never issued to anonymous callers.
 */
router.post('/acquire', acquireKeyController);
router.post('/release', releaseKeyController);

export default router;
