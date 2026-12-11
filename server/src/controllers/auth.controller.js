import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { getPool } from '../config/db.js';
import { env } from '../config/env.js';

const BCRYPT_ROUNDS = 12;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 72; // bcrypt ignores anything beyond 72 bytes
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Compared against when the e-mail is unknown, so the response time does not
// reveal whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

const signToken = (user) =>
  jwt.sign({ id: user.id, email: user.email }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: env.jwtExpiresIn,
  });

const normalizeEmail = (value) => String(value ?? '').trim().toLowerCase();

const isEmailDomainAllowed = (email) =>
  env.allowedEmailDomains.includes('*') ||
  env.allowedEmailDomains.includes(email.slice(email.lastIndexOf('@') + 1));

export const registerUser = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }
    if (!isEmailDomainAllowed(email)) {
      return res.status(403).json({ error: 'Registration is not open for this email domain' });
    }
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      return res.status(400).json({
        error: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters`,
      });
    }

    const pool = getPool();

    const [existingUsers] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existingUsers.length > 0) {
      return res.status(409).json({ error: 'Email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const [result] = await pool.query('INSERT INTO users (email, password_hash) VALUES (?, ?)', [email, passwordHash]);

    const token = signToken({ id: result.insertId, email });
    res.status(201).json({ status: true, message: 'User registered successfully', token, email });
  } catch (err) {
    console.error('[Auth] Registration error:', err);
    res.status(500).json({ error: 'Registration failed on server side' });
  }
};

export const loginUser = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;

    if (!email || typeof password !== 'string' || password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const pool = getPool();
    const [users] = await pool.query('SELECT id, email, password_hash FROM users WHERE email = ?', [email]);
    const user = users[0];

    // Always run one bcrypt comparison, whether or not the user exists.
    const isValidPassword = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !isValidPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    res.json({ status: true, message: 'Login successful', token: signToken(user), email: user.email });
  } catch (err) {
    console.error('[Auth] Login error:', err);
    res.status(500).json({ error: 'Login failed on server side' });
  }
};
