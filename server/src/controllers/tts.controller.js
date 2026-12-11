import { getBestKey, releaseKey } from '../services/ttsPool.service.js';

/**
 * "Key rental" for desktop clients. Increments the concurrency counter of the
 * least-used key and returns it. Mounted behind requireAuth.
 */
export const acquireKeyController = async (req, res) => {
  try {
    const selectedPoolKey = await getBestKey();
    res.json({
      status: true,
      keyId: selectedPoolKey.id,
      keyValue: selectedPoolKey.keyValue
    });
  } catch (err) {
    console.error('[Broker] Failed to acquire key:', err.message);
    res.status(503).json({ error: "No API keys available" });
  }
};

/**
 * Returns a rented key to the pool.
 */
export const releaseKeyController = async (req, res) => {
  try {
    const keyId = Number(req.body?.keyId);
    if (!Number.isInteger(keyId) || keyId <= 0) {
      return res.status(400).json({ error: "A valid keyId is required" });
    }

    await releaseKey(keyId);
    res.json({ status: true, message: "Key released successfully" });
  } catch (err) {
    console.error('[Broker] Failed to release key:', err.message);
    res.status(500).json({ error: "Failed to release key" });
  }
};

export const getAvailableVoices = async (req, res) => {
  const { TTS_LANG_MAP } = await import("../config/ttsLanguages.js");
  res.json({ status: true, languages: TTS_LANG_MAP });
};
