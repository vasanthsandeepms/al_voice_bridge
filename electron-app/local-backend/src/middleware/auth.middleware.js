import jwt from "jsonwebtoken";

// The cloud server issues and verifies the JWT. This process only needs to
// know *who* is using the app so projects are stored per user, and it is only
// reachable from the Electron window on loopback (see app.js), so the token is
// decoded rather than verified — verification happens server-side on every
// translate / TTS-key call, which is where the token grants anything.
export const requireAuth = (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  const payload = token ? jwt.decode(token) : null;

  if (!payload || !payload.email) {
    return res.status(401).json({ status: false, error: "Authentication required" });
  }
  if (payload.exp && payload.exp * 1000 < Date.now()) {
    return res.status(401).json({ status: false, error: "Session expired. Please sign in again." });
  }

  req.user = { id: payload.id, email: String(payload.email).toLowerCase() };
  next();
};
