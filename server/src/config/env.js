import dotenv from 'dotenv';

// Loaded first (see server.js) so every module below sees a fully populated
// process.env, and validated up front so a misconfigured server refuses to
// start instead of running with silent insecure defaults.
dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';
const problems = [];

const required = (name, { allowEmpty = false } = {}) => {
  const value = process.env[name];
  if (value === undefined || (!allowEmpty && value.trim() === '')) {
    problems.push(`${name} is not set`);
    return '';
  }
  return value.trim();
};

const positiveInt = (name) => {
  const n = Number(required(name));
  if (!Number.isInteger(n) || n <= 0) problems.push(`${name} must be a positive integer`);
  return n;
};

const list = (name) =>
  (process.env[name] || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

export const env = {
  isProduction,
  port: positiveInt('PORT'),

  db: {
    host: required('DB_HOST'),
    user: required('DB_USER'),
    // An empty database password is tolerated only outside production.
    password: required('DB_PASSWORD', { allowEmpty: !isProduction }),
    name: required('DB_NAME'),
  },

  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: required('JWT_EXPIRES_IN'),

  // Separate, fixed credential for the /admin "create user" page — not a
  // regular user account, so account creation never depends on one existing.
  admin: {
    username: required('ADMIN_USERNAME'),
    passwordHash: required('ADMIN_PASSWORD_HASH'),
  },

  ollama: {
    host: required('OLLAMA_HOST'),
    port: positiveInt('OLLAMA_PORT'),
    model: required('OLLAMA_MODEL'),
  },

  // Registration is limited to these e-mail domains. Use "*" to allow any
  // domain explicitly (never the default).
  allowedEmailDomains: list('ALLOWED_EMAIL_DOMAINS'),
  // Browser origins allowed by CORS. Empty = no CORS headers at all (the
  // desktop app calls this API from Node, not from a browser).
  corsOrigins: list('CORS_ORIGINS'),

};

if (env.jwtSecret && env.jwtSecret.length < 32) {
  problems.push('JWT_SECRET must be at least 32 characters');
}
if (env.allowedEmailDomains.length === 0) {
  problems.push('ALLOWED_EMAIL_DOMAINS is not set (use "*" to allow any domain)');
}
if (env.admin.passwordHash && !/^\$2[aby]\$/.test(env.admin.passwordHash)) {
  problems.push('ADMIN_PASSWORD_HASH must be a bcrypt hash, not a plaintext password (see .env.example)');
}

if (problems.length > 0) {
  throw new Error(`Invalid server configuration:\n - ${problems.join('\n - ')}\nSee .env.example.`);
}
