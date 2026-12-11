// Client for the AL VoiceBridge cloud server: authentication, Ollama
// translation and the Google TTS key broker. The server URL is supplied by
// the Electron main process (AL_SERVER_URL).
const BASE_URL = (process.env.AL_SERVER_URL || '').replace(/\/+$/, '');

export class ServerError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * JSON request to the cloud server.
 * @param {string} path      e.g. "/api/auth/login"
 * @param {object} [opts]    { method, body, token, timeoutMs }
 * @returns {Promise<object>} parsed JSON body; throws ServerError on non-2xx
 *                            (status 502 when the server cannot be reached).
 */
export const serverRequest = async (path, { method = 'POST', body, token, timeoutMs = 60_000 } = {}) => {
  if (!BASE_URL) throw new ServerError(500, 'Server URL is not configured');

  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    console.error('[Server] Request failed:', path, e.message);
    throw new ServerError(502, 'Cannot reach the AL VoiceBridge server. Check your connection.');
  }

  let data = {};
  try {
    data = await res.json();
  } catch { /* non-JSON body */ }

  if (!res.ok) {
    throw new ServerError(res.status, data.error || data.message || `Server error (${res.status})`);
  }
  return data;
};

export const bearerFrom = (req) => {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
};
