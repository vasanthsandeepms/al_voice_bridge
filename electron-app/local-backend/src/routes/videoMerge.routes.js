import express from "express";
import { mergeFinalVideoController } from "../controllers/videoMerge.controller.js";

const router = express.Router();

router.post("/merge", mergeFinalVideoController);

export default router;
