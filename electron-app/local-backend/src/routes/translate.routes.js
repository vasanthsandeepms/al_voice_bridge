import express from "express";
import { translateSRTController } from "../controllers/translate.controller.js";

const router = express.Router();

router.post("/srt", translateSRTController);

export default router;
