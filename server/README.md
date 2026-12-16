# AL-VoiceBridge server

API used by the AL Video Converter desktop app.

| Endpoint | Auth | Purpose |
|---|---|---|
| `POST /api/auth/login` | – (rate limited) | Sign in (MySQL + bcrypt), returns a JWT |
| `POST /api/llm/translate` | JWT | Subtitle translation through Ollama |
| `POST /api/broker/acquire`, `/release` | JWT | Lease / return a Google TTS API key from the pool |
| `GET /api/tts/voices` | JWT | Available voices per language |
| `GET /api/health` | – | Liveness |
| `GET /admin` | Basic Auth (`ADMIN_*`) | Simple page to create/list user accounts |

There is no public self-service registration. Accounts are created by an administrator at
`/admin`, protected by its own `ADMIN_USERNAME` / `ADMIN_PASSWORD_HASH` credential (separate
from regular user accounts, so account creation never depends on one already existing).

## Run

```bash
npm install
cp .env.example .env     # fill in every value; the server refuses to start otherwise
npm start
```

Required: MySQL, Ollama with the configured model, at least one `GOOGLE_TTS_API_KEY_<n>`.

## Security

- No secrets or fallbacks in code: configuration is validated at start-up (`src/config/env.js`).
- Account creation (admin-only) limited to `ALLOWED_EMAIL_DOMAINS`; passwords 8-72 characters, bcrypt (12 rounds).
- Failed sign-ins are rate limited (20 / 15 min / IP); constant-time behaviour for unknown users.
- JWT (HS256 pinned). TTS keys are only issued to authenticated users.
- `helmet`, no CORS unless `CORS_ORIGINS` is set, request bodies capped, generic error responses.
- **Run behind HTTPS** (reverse proxy / load balancer): tokens and TTS keys cross this API.
