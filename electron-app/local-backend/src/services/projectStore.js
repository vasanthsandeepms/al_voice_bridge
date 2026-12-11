import fs from "fs";
import path from "path";

// Projects live in a JSON file in the app's workspace (the process cwd, set by
// the Electron main process to a per-user folder). Every project is scoped to
// the signed-in user's email; the ids/columns mirror what the web app stored
// in MySQL so the UI needs no changes.
const FILE = () => path.resolve("projects.json");

const load = () => {
  try {
    return JSON.parse(fs.readFileSync(FILE(), "utf8"));
  } catch {
    return { nextId: 1, projects: [] };
  }
};

// Write-then-rename so a crash mid-save can't leave a truncated file.
const save = (db) => {
  const tmp = `${FILE()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE());
};

const now = () => new Date().toISOString();

export const listProjects = (owner) => {
  const { projects } = load();
  return projects
    .filter((p) => p.owner === owner)
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))
    .map(({ id, name, target_language, updated_at, created_at }) => ({
      id, name, target_language, updated_at, created_at, is_shared: false,
    }));
};

export const getProject = (owner, id) => {
  const p = load().projects.find((x) => x.id === Number(id) && x.owner === owner);
  return p || null;
};

export const createProject = (owner, name) => {
  const db = load();
  const project = {
    id: db.nextId++, owner, name,
    video_file: null, target_language: null, subtitles_json: null,
    final_audio_file: null, final_video_file: null,
    bg_audio_file: null, bg_audio_volume: 0.5,
    subtitle_style_json: null, selected_voice_json: null,
    created_at: now(), updated_at: now(),
  };
  db.projects.push(project);
  save(db);
  return project.id;
};

export const updateProject = (owner, id, fields) => {
  const db = load();
  const p = db.projects.find((x) => x.id === Number(id) && x.owner === owner);
  if (!p) return false;
  Object.assign(p, fields, { updated_at: now() });
  save(db);
  return true;
};

export const deleteProject = (owner, id) => {
  const db = load();
  const before = db.projects.length;
  db.projects = db.projects.filter((x) => !(x.id === Number(id) && x.owner === owner));
  if (db.projects.length === before) return false;
  save(db);
  return true;
};
