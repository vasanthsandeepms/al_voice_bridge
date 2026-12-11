import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  listProjects, getProject, createProject, updateProject, deleteProject,
} from "../services/projectStore.js";

const router = express.Router();

// Every route below needs req.user, and none of it is meant to be public.
router.use(requireAuth);

// Maps the JSON keys the frontend sends to the stored fields. Only keys
// actually present in the request body are written, so partial autosave
// payloads never clobber fields they didn't touch.
const FIELD_MAP = {
  name:            { column: "name" },
  videoFile:       { column: "video_file" },
  subtitles:       { column: "subtitles_json", toDb: (v) => JSON.stringify(v ?? []) },
  targetLanguage:  { column: "target_language" },
  finalAudioFile:  { column: "final_audio_file" },
  finalVideoFile:  { column: "final_video_file" },
  bgAudioFile:     { column: "bg_audio_file" },
  bgAudioVolume:   { column: "bg_audio_volume" },
  selectedVoice:   { column: "selected_voice_json", toDb: (v) => JSON.stringify(v ?? null) },
  subtitleStyle:   { column: "subtitle_style_json", toDb: (v) => JSON.stringify(v ?? null) },
};

const safeParse = (text, fallback) => {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
};

const toProjectJson = ({ owner, ...row }) => ({
  ...row,
  subtitles: row.subtitles_json ? safeParse(row.subtitles_json, []) : [],
  selected_voice: row.selected_voice_json ? safeParse(row.selected_voice_json, null) : null,
  subtitle_style: row.subtitle_style_json ? safeParse(row.subtitle_style_json, null) : null,
});

router.get("/", (req, res) => {
  res.json({ status: true, projects: listProjects(req.user.email) });
});

// Create, or upsert-by-id for autosave.
router.post("/", (req, res) => {
  const { id } = req.body || {};

  if (!id) {
    const name = String(req.body?.name || "").trim();
    if (!name) {
      return res.status(400).json({ status: false, error: "Project name is required" });
    }
    return res.json({ status: true, projectId: createProject(req.user.email, name) });
  }

  const fields = {};
  for (const [jsonKey, { column, toDb }] of Object.entries(FIELD_MAP)) {
    if (Object.prototype.hasOwnProperty.call(req.body, jsonKey)) {
      fields[column] = toDb ? toDb(req.body[jsonKey]) : req.body[jsonKey];
    }
  }
  if (!updateProject(req.user.email, id, fields)) {
    return res.status(404).json({ status: false, error: "Project not found" });
  }
  res.json({ status: true, projectId: id });
});

router.get("/:id", (req, res) => {
  const project = getProject(req.user.email, req.params.id);
  if (!project) return res.status(404).json({ status: false, error: "Project not found" });
  res.json({ status: true, project: toProjectJson(project) });
});

router.delete("/:id", (req, res) => {
  if (!deleteProject(req.user.email, req.params.id)) {
    return res.status(404).json({ status: false, error: "Project not found" });
  }
  res.json({ status: true });
});

// Projects are stored on this computer, so sharing between accounts is not
// available in the desktop app.
router.get("/:id/shares", (req, res) => {
  if (!getProject(req.user.email, req.params.id)) {
    return res.status(404).json({ status: false, error: "Project not found" });
  }
  res.json({ status: true, shares: [] });
});

router.post("/:id/share", (req, res) => {
  res.status(501).json({ status: false, error: "Sharing projects is not available in the desktop app" });
});

router.delete("/:id/share/:userId", (req, res) => {
  res.json({ status: true });
});

export default router;
