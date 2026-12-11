import express from "express";
import multer from "multer";
import { processVideoController, getWaveformController, getExportProgressController } from "../controllers/video.controller.js";
import { sanitizeUploadName } from "../utils/safePath.js";
import { uploadPolicy } from '../utils/uploadPolicy.js';

const router = express.Router();

const storage = multer.diskStorage({
  destination: "uploads",
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + sanitizeUploadName(file.originalname));
  }
});

const upload = multer({ storage, ...uploadPolicy });

router.post("/process", upload.single("video"), processVideoController);
router.get("/waveform", getWaveformController);
router.get("/progress/:jobId", getExportProgressController);

export default router;
