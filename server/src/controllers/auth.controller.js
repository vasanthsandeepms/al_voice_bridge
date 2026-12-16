import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { getPool } from '../config/db.js';
import { env } from '../config/env.js';
import { normalizeEmail, MAX_PASSWORD_LENGTH, BCRYPT_ROUNDS } from '../services/users.service.js';

// Compared against when the e-mail is unknown, so the response time does not
// reveal whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

const signToken = (user) =>
  jwt.sign({ id: user.id, email: user.email }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: env.jwtExpiresIn,
  });

// There is no public self-service registration — accounts are created only
// by an administrator (see routes/admin.routes.js).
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
