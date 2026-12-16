import express from "express";
import { serverRequest, ServerError } from "../config/server.js";

const router = express.Router();

// The web UI asks for a CSRF token before login. The desktop app has no
// cross-site attack surface (loopback + per-launch app token), so this only
// keeps the UI flow unchanged.
router.get("/csrf", (req, res) => res.json({ status: true, csrfToken: "desktop" }));

// Accounts are created by an administrator on the server (see server/src/admin),
// never self-service from the desktop app — this proxies sign-in only.
router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  try {
    const data = await serverRequest("/api/auth/login", { body: { email, password } });
    res.json({ ...data, status: true });
  } catch (e) {
    const status = e instanceof ServerError ? e.status : 500;
    res.status(status).json({ status: false, error: e.message });
  }
});

export default router;
