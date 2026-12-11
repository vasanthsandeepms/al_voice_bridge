import express from "express";
import { generateFinalAudio, getAvailableVoices } from "../controllers/tts.controller.js";

const router = express.Router();

router.post("/generate", generateFinalAudio);
router.get("/voices", getAvailableVoices);

export default router;
