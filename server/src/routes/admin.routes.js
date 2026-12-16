import { Router } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAdmin } from '../middlewares/admin.middleware.js';
import { listUsersController, createUserController } from '../controllers/admin.controller.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = Router();

router.use(requireAdmin);

// Same "custom header on every mutating request" defense-in-depth used
// elsewhere in this codebase: a plain HTML form/link cannot set it, so this
// also rules out classic CSRF against a Basic-Auth-cached browser session.
router.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.headers['x-requested-with'] !== 'XMLHttpRequest') {
    return res.status(403).json({ status: false, error: 'Missing required request header' });
  }
  next();
});

router.get('/users', listUsersController);
router.post('/users', createUserController);
router.get('/', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'admin', 'index.html')));

export default router;
