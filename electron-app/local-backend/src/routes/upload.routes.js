import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { sanitizeUploadName } from '../utils/safePath.js';
import { uploadPolicy } from '../utils/uploadPolicy.js';

const router = express.Router();

const uploadDir = path.resolve('uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + sanitizeUploadName(file.originalname);
    cb(null, unique);
  }
});

const upload = multer({ storage, ...uploadPolicy });

router.post('/', upload.single('video'), (req, res) => {
  res.json({
    status: true,
    filename: req.file.filename
  });
});

router.post('/audio', upload.single('audio'), (req, res) => {
  res.json({
    status: true,
    filename: req.file.filename
  });
});

export default router;
