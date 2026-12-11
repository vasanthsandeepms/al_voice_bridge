# AL VoiceBridge

Multilingual video dubbing: a Windows desktop app plus the cloud server it talks to.

## Structure

- **`electron-app/`** — the Windows desktop application (Electron + React). Runs FFmpeg and
  Whisper.cpp locally for video processing and speech-to-text; talks to the server below for
  sign-in, translation, and voice generation. See `electron-app/README.md` to build and run it.
- **`server/`** — the cloud server (Node.js + Express + MySQL). Handles authentication, subtitle
  translation (via Ollama), and the Google Text-to-Speech key pool. See `server/README.md` to
  configure and run it.

## How they fit together

```
Electron app (user's PC)                      AL-VoiceBridge server
──────────────────────────                    ─────────────────────
FFmpeg (audio extract/merge)                  Node.js + Express
Whisper.cpp (speech → text)         ────▶     MySQL (accounts, projects, TTS key pool)
Local Express server                          Ollama — subtitle translation
                                               Google Cloud TTS — voice generation
```

Videos never leave the user's PC. Only subtitle text is sent to the server for translation, and
a Google TTS key is leased per job and never stored in the app.

Neither folder commits secrets, build output, or downloaded binaries (FFmpeg/Whisper/node_modules)
— see each folder's own `.gitignore` and README for how to fetch/configure those locally.
