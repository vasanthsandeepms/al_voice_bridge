# AL Video Converter (AL-VoiceBridge desktop)

Windows desktop application (Electron) for multilingual video dubbing.

## How it works

| Runs inside the app (on the user's PC) | Runs on the AL-VoiceBridge server |
|---|---|
| React UI | Sign-in / registration (MySQL, bcrypt, JWT) |
| Local API on `127.0.0.1` (Express) | Translation with Ollama |
| ffmpeg / ffprobe (bundled) | Google TTS key pool (keys leased per job) |
| Whisper speech-to-text (whisper.cpp + `base` model, bundled) | |
| Uploads, outputs, projects (per-user folder) | |

Videos never leave the PC. Only subtitle text is sent to the server for translation.
Server code: the `AL-Videobridge-api` repository (branch `clean-server-v2` lineage).

## Configuration

The server address is **not** stored in source. It is resolved at run time, in this order:

1. `AL_SERVER_URL` environment variable
2. `%APPDATA%\AL Video Converter\config.json` → `{ "serverUrl": "https://..." }`
3. `server.config.json` written into the installer at build time

Anything other than `localhost` must be `https://`.

## Build (Windows, Node 22+)

```powershell
npm install
$env:AL_SERVER_URL = "https://voicebridge.example.com"   # baked into the installer
npm run dist                                              # -> release\*.exe and *.zip
```

`npm run dist` builds the UI, downloads and **checksum-verifies** the Whisper binaries and model
(`scripts/binaries.lock.json`), writes `resources/server.config.json` from `AL_SERVER_URL`, and
packages with electron-builder. `resources/bin/` and `resources/server.config.json` are generated
and git-ignored.

Run unpackaged: `npm start` (needs `npm run fetch:bin` once).

## Security notes

- Renderer: `contextIsolation`, `sandbox`, no Node integration, strict CSP, all permissions denied,
  navigation and new windows blocked, DevTools off in release builds.
- Local API: bound to `127.0.0.1`; every request needs a per-launch random token that only the app
  window carries, plus an exact `Host` header check (DNS-rebinding guard).
- Electron fuses: `RunAsNode`, `NODE_OPTIONS` and `--inspect` disabled; app loads only from `app.asar`.
- No secrets in the app: the Google TTS key is leased from the server per job and kept in memory only.
- Uploads are limited to video/audio files, max 4 GiB.
- Project sharing between accounts is not available (projects are stored locally).

The installer is unsigned; sign it with your code-signing certificate for distribution
(electron-builder `win.certificateFile` / `CSC_LINK`).
