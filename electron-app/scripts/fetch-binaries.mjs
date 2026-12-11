// Assembles resources/bin for packaging:
//   ffmpeg.exe / ffprobe.exe       from the ffmpeg-static / ffprobe-static packages
//   whisper/whisper-cli.exe + DLLs from the whisper.cpp release (CPU build)
//   models/ggml-base.bin           the multilingual Whisper "base" model
// Download URLs and their SHA-256 checksums are pinned in binaries.lock.json;
// a download whose checksum does not match is rejected.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const bin = path.join(root, 'resources', 'bin');
const whisperDir = path.join(bin, 'whisper');
const modelsDir = path.join(bin, 'models');
const lock = JSON.parse(fs.readFileSync(path.join(here, 'binaries.lock.json'), 'utf8'));

const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

const verify = (file, expected, label) => {
  const actual = sha256(file);
  if (actual !== expected) {
    fs.rmSync(file, { force: true });
    throw new Error(`${label}: checksum mismatch (expected ${expected}, got ${actual}). File removed.`);
  }
};

const download = async ({ url, sha256: expected }, dest, label) => {
  console.log(`  downloading ${url}`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
  const tmp = `${dest}.part`;
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmp));
  fs.renameSync(tmp, dest);
  verify(dest, expected, label);
};

const findFile = (dir, name) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findFile(full, name);
      if (hit) return hit;
    } else if (entry.name.toLowerCase() === name) {
      return full;
    }
  }
  return null;
};

fs.mkdirSync(whisperDir, { recursive: true });
fs.mkdirSync(modelsDir, { recursive: true });

// --- ffmpeg / ffprobe (integrity comes from package-lock.json)
console.log('[bin] ffmpeg + ffprobe');
fs.copyFileSync(require('ffmpeg-static'), path.join(bin, 'ffmpeg.exe'));
fs.copyFileSync(require('ffprobe-static').path, path.join(bin, 'ffprobe.exe'));

// --- whisper.cpp
if (!fs.existsSync(path.join(whisperDir, 'whisper-cli.exe'))) {
  console.log('[bin] whisper.cpp');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'whisper-'));
  const zip = path.join(tmp, 'whisper.zip');
  await download(lock.whisperZip, zip, 'whisper.cpp release');
  // Windows' bundled bsdtar handles zip; a GNU tar earlier on PATH (Git Bash) does not.
  const systemRoot = process.env.SystemRoot;
  const winTar = systemRoot ? path.join(systemRoot, 'System32', 'tar.exe') : null;
  execFileSync(winTar && fs.existsSync(winTar) ? winTar : 'tar', ['-xf', zip, '-C', tmp]);
  const cli = findFile(tmp, 'whisper-cli.exe');
  if (!cli) throw new Error('whisper-cli.exe not found in the whisper.cpp release archive');
  for (const f of fs.readdirSync(path.dirname(cli))) {
    if (/^whisper-cli\.exe$/i.test(f) || /\.dll$/i.test(f)) {
      fs.copyFileSync(path.join(path.dirname(cli), f), path.join(whisperDir, f));
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}

// --- model (re-verified even when cached)
const model = path.join(modelsDir, 'ggml-base.bin');
if (!fs.existsSync(model)) {
  console.log('[bin] whisper base model');
  await download(lock.whisperModel, model, 'whisper base model');
} else {
  verify(model, lock.whisperModel.sha256, 'whisper base model');
}

console.log('[bin] ready:', fs.readdirSync(bin).join(', '));
