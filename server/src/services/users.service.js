import bcrypt from 'bcrypt';
import { getPool } from '../config/db.js';
import { env } from '../config/env.js';

export const BCRYPT_ROUNDS = 12;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 72; // bcrypt ignores anything beyond 72 bytes
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class UserInputError extends Error {}

export const normalizeEmail = (value) => String(value ?? '').trim().toLowerCase();

const isEmailDomainAllowed = (email) =>
  env.allowedEmailDomains.includes('*') ||
  env.allowedEmailDomains.includes(email.slice(email.lastIndexOf('@') + 1));

/**
 * Creates a user account. Accounts are created only by an administrator
 * (see routes/admin.routes.js) — there is no public self-service signup.
 * Throws UserInputError (400/409-shaped, safe to show the admin) on bad input.
 */
export const createUser = async (rawEmail, password) => {
  const email = normalizeEmail(rawEmail);

  if (!email || !password) {
    throw new UserInputError('Email and password are required');
  }
  if (!EMAIL_RE.test(email)) {
    throw new UserInputError('Invalid email address');
  }
  if (!isEmailDomainAllowed(email)) {
    throw new UserInputError('This email domain is not in ALLOWED_EMAIL_DOMAINS');
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new UserInputError(`Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters`);
  }

  const pool = getPool();
  const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  if (existing.length > 0) {
    throw new UserInputError('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const [result] = await pool.query('INSERT INTO users (email, password_hash) VALUES (?, ?)', [email, passwordHash]);
  return { id: result.insertId, email };
};

export const listUsers = async () => {
  const pool = getPool();
  const [rows] = await pool.query('SELECT id, email, created_at FROM users ORDER BY created_at DESC');
  return rows;
};
