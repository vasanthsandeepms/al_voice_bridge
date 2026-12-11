// Writes resources/server.config.json for the build from the AL_SERVER_URL
// environment variable, so no server address is ever committed to source.
//   AL_SERVER_URL=https://voicebridge.example.com npm run dist
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'resources', 'server.config.json');
const raw = process.env.AL_SERVER_URL;

if (!raw) {
  console.error('AL_SERVER_URL is not set. Example: AL_SERVER_URL=https://voicebridge.example.com npm run dist');
  process.exit(1);
}

let url;
try {
  url = new URL(raw);
} catch {
  console.error(`AL_SERVER_URL is not a valid URL: ${raw}`);
  process.exit(1);
}

const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
if (url.protocol !== 'https:' && !isLoopback) {
  console.error('AL_SERVER_URL must use https:// (plain http is only allowed for localhost builds).');
  process.exit(1);
}

fs.writeFileSync(out, JSON.stringify({ serverUrl: url.origin }, null, 2) + '\n');
console.log(`[config] server.config.json -> ${url.origin}`);
