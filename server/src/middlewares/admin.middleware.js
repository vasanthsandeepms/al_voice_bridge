import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';

const safeEqual = (a, b) => {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

/**
 * HTTP Basic Auth for the /admin surface. This is a separate, fixed
 * credential (ADMIN_USERNAME / ADMIN_PASSWORD_HASH in .env) — intentionally
 * not a regular user account, so the one tool that creates user accounts
 * does not itself depend on a user account existing.
 */
export const requireAdmin = async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, encoded] = header.split(' ');

  const challenge = () => {
    res.set('WWW-Authenticate', 'Basic realm="AL VoiceBridge admin"');
    return res.status(401).send('Authentication required');
  };

  if (scheme !== 'Basic' || !encoded) return challenge();

  let username = '';
  let password = '';
  try {
    [username, password = ''] = Buffer.from(encoded, 'base64').toString('utf8').split(':');
  } catch {
    return challenge();
  }

  const validUsername = safeEqual(username, env.admin.username);
  const validPassword = await bcrypt.compare(password, env.admin.passwordHash);
  if (!validUsername || !validPassword) return challenge();

  next();
};
