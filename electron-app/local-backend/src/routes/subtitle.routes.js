import express from "express";
import {
  generateSubtitleController,
  saveEditedSubtitles
} from "../controllers/subtitle.controller.js";

const router = express.Router();

router.post("/generate", generateSubtitleController);
router.post("/save", saveEditedSubtitles);

export default router;
