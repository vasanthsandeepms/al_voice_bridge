import { Router } from 'express';
import { loginUser } from '../controllers/auth.controller.js';

const router = Router();

// No public /register — accounts are created by an administrator via /admin.
router.post('/login', loginUser);

export default router;
