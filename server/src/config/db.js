import mysql from 'mysql2/promise';
import { env } from './env.js';

let pool;

export const initDB = async () => {
  try {
    const connection = await mysql.createConnection({
      host: env.db.host,
      user: env.db.user,
      password: env.db.password,
    });

    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${env.db.name}\`;`);
    await connection.end();

    pool = mysql.createPool({
      host: env.db.host,
      user: env.db.user,
      password: env.db.password,
      database: env.db.name,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });

    const poolConnection = await pool.getConnection();
    console.log('[MySQL] Connected to database successfully.');

    await poolConnection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(191) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    try {
      await poolConnection.query(`ALTER TABLE users CHANGE username email VARCHAR(191) NOT NULL UNIQUE;`);
      console.log('[MySQL] Migrated users table column username to email.');
    } catch (e) {
      // Column already migrated (or table created with "email"): nothing to do.
    }

    console.log('[MySQL] Users table ready.');

    await poolConnection.query(`
      CREATE TABLE IF NOT EXISTS projects (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        name VARCHAR(255) NOT NULL,
        video_file VARCHAR(255),
        target_language VARCHAR(50),
        subtitles_json LONGTEXT,
        final_audio_file VARCHAR(255),
        final_video_file VARCHAR(255),
        bg_audio_file VARCHAR(255),
        bg_audio_volume FLOAT DEFAULT 0.5,
        subtitle_style_json TEXT,
        selected_voice_json TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    try { await poolConnection.query(`ALTER TABLE projects ADD COLUMN bg_audio_file VARCHAR(255);`); } catch (e) { /* column exists */ }
    try { await poolConnection.query(`ALTER TABLE projects ADD COLUMN bg_audio_volume FLOAT DEFAULT 0.5;`); } catch (e) { /* column exists */ }
    try { await poolConnection.query(`ALTER TABLE projects ADD COLUMN subtitle_style_json TEXT;`); } catch (e) { /* column exists */ }
    try { await poolConnection.query(`ALTER TABLE projects ADD COLUMN selected_voice_json TEXT;`); } catch (e) { /* column exists */ }
    console.log('[MySQL] Project table migrations checked.');

    console.log('[MySQL] Projects table ready.');
    await poolConnection.query(`
      CREATE TABLE IF NOT EXISTS project_shares (
        project_id INT NOT NULL,
        user_id INT NOT NULL,
        shared_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (project_id, user_id),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    console.log('[MySQL] Project shares table ready.');

    await poolConnection.query(`
      CREATE TABLE IF NOT EXISTS api_keys_pool (
        id INT AUTO_INCREMENT PRIMARY KEY,
        key_name VARCHAR(100) NOT NULL UNIQUE,
        active_requests INT DEFAULT 0,
        last_used TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    console.log('[MySQL] API Key Pool table ready.');

    // Sync the pool with the environment: every GOOGLE_TTS_API_KEY_<n> variable
    // that has a value becomes a pool entry. Only the variable NAME is stored
    // in the database; key values live in the environment.
    const keyNames = Object.keys(process.env).filter(
      (name) => /^GOOGLE_TTS_API_KEY_\d+$/.test(name) && process.env[name]
    );
    for (const keyName of keyNames) {
      await poolConnection.query(
        `INSERT IGNORE INTO api_keys_pool (key_name) VALUES (?)`,
        [keyName]
      );
    }
    if (keyNames.length === 0) {
      console.warn('[MySQL] No GOOGLE_TTS_API_KEY_<n> variables set: audio generation will be unavailable.');
    }
    console.log(`[MySQL] API Key Pool synced (${keyNames.length} key(s)).`);

    poolConnection.release();

    return pool;

  } catch (error) {
    console.error('[MySQL] Database initialization failed:', error.message);
    process.exit(1);
  }
};

export const getPool = () => {
  if (!pool) throw new Error("Database pool has not been initialized yet.");
  return pool;
};
