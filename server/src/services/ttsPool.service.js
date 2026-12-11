import { getPool } from '../config/db.js';

/**
 * Gets the best API key from the pool (one with the least active requests).
 * Increments the active_requests counter for that key.
 * @returns {Promise<{id: number, keyName: string, keyValue: string}>}
 */
export const getBestKey = async () => {
    const pool = getPool();
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        // 1. Find the key with the minimum active requests
        const [rows] = await connection.query(
            `SELECT id, key_name FROM api_keys_pool ORDER BY active_requests ASC LIMIT 1 FOR UPDATE`
        );

        if (rows.length === 0) {
            throw new Error("No API keys found in the pool.");
        }

        const selectedKey = rows[0];
        const keyName = selectedKey.key_name;
        const keyValue = process.env[keyName];

        if (!keyValue) {
            throw new Error(`API Key ${keyName} is defined in DB but missing from .env`);
        }

        // 2. Increment active_requests
        await connection.query(
            `UPDATE api_keys_pool SET active_requests = active_requests + 1 WHERE id = ?`,
            [selectedKey.id]
        );

        await connection.commit();
        
        console.log(`[TTS Pool] Selected ${keyName} (New active requests: incremented)`);
        
        return {
            id: selectedKey.id,
            keyName: keyName,
            keyValue: keyValue
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

/**
 * Decrements the active_requests counter for a specific key.
 * @param {number} keyId - The ID of the key in the database.
 */
export const releaseKey = async (keyId) => {
    const pool = getPool();
    try {
        await pool.query(
            `UPDATE api_keys_pool SET active_requests = GREATEST(0, active_requests - 1) WHERE id = ?`,
            [keyId]
        );
        console.log(`[TTS Pool] Released key ID ${keyId}`);
    } catch (error) {
        console.error(`[TTS Pool] Error releasing key ID ${keyId}:`, error.message);
    }
};
