// Subtitle objects in this codebase come from two places:
//  1. srt-parser-2 output ({ id, startTime, endTime, text }), and
//  2. the browser (EditorPage.jsx), which sends back the same shape plus
//     optional numeric editing fields: timingOffset, beforeGap, afterGap,
//     playbackSpeed (or "speed"), and, after a translate round-trip,
//     originalText.
//
// startTime/endTime are consumed downstream by srtTimeToSeconds()
// (backend/src/utils/time.js), which blindly calls .split(":") /
// .split(",") on them, and by srt-parser-2's own toSrt(). Both expect the
// literal SRT timestamp format "HH:MM:SS,mmm". text is forwarded as JSON
// to the Google Translate/TTS REST APIs and, on the frontend, rendered via
// plain JSX text interpolation ({segment.text}), never
// dangerouslySetInnerHTML, so React already HTML-escapes it on render.
// Sanitizing here is defense in depth against the value being reused
// somewhere that doesn't auto-escape (the saved .srt file, TTS/translate
// request bodies, logs) rather than a fix for an XSS sink we found.

const SRT_TIMESTAMP_RE = /^\d{2}:\d{2}:\d{2},\d{3}$/;
const MAX_SUBTITLES = 10000; // generous, far beyond any real video's caption count
const MAX_TEXT_LENGTH = 5000; // generous per-line bound; guards against payload abuse
const HTML_TAG_RE = /<[^>]*>/g;
// Strip C0 control characters except tab (0x09), LF (0x0A), and CR (0x0D).
const CONTROL_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F]/g;

class SubtitleValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "SubtitleValidationError";
  }
}

function sanitizeSubtitleText(value, label) {
  if (typeof value !== "string") {
    throw new SubtitleValidationError(`${label} must be a string`);
  }

  const stripped = value
    .replace(HTML_TAG_RE, "") // remove markup, including <script>...</script> tags themselves
    .replace(CONTROL_CHARS_RE, "")
    .trim();

  if (stripped.length > MAX_TEXT_LENGTH) {
    throw new SubtitleValidationError(`${label} exceeds maximum length`);
  }

  return stripped;
}

function sanitizeTimestamp(value, label) {
  if (typeof value !== "string" || !SRT_TIMESTAMP_RE.test(value)) {
    throw new SubtitleValidationError(`${label} must be an "HH:MM:SS,mmm" timestamp`);
  }
  return value;
}

// Bounds are generous enough not to clip any real editing use case, but
// stop a crafted numeric field (e.g. beforeGap: 999999999) from causing
// generateSilence() to render a multi-gigabyte silent audio file, since
// that value flows almost directly into an "ffmpeg -t <duration>" argument.
function sanitizeBoundedNumber(value, { fallback, min, max, label }) {
  if (value === undefined || value === null) {
    return fallback;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new SubtitleValidationError(`${label} must be a finite number`);
  }
  return Math.min(max, Math.max(min, num));
}

function sanitizeSubtitleEntry(entry, index) {
  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
    throw new SubtitleValidationError(`subtitles[${index}] must be an object`);
  }

  const sanitized = {
    // srt-parser-2 ids are conventionally 1-based sequential strings;
    // preserve a caller-supplied id if present, otherwise fall back to the
    // entry's position so downstream toSrt() always gets a usable id.
    id: entry.id !== undefined && entry.id !== null ? String(entry.id) : String(index + 1),
    startTime: sanitizeTimestamp(entry.startTime, `subtitles[${index}].startTime`),
    endTime: sanitizeTimestamp(entry.endTime, `subtitles[${index}].endTime`),
    text: sanitizeSubtitleText(entry.text, `subtitles[${index}].text`),
    timingOffset: sanitizeBoundedNumber(entry.timingOffset, {
      fallback: 0,
      min: -3600,
      max: 3600,
      label: `subtitles[${index}].timingOffset`,
    }),
    beforeGap: sanitizeBoundedNumber(entry.beforeGap, {
      fallback: 0,
      min: 0,
      max: 3600,
      label: `subtitles[${index}].beforeGap`,
    }),
    afterGap: sanitizeBoundedNumber(entry.afterGap, {
      fallback: 0,
      min: 0,
      max: 3600,
      label: `subtitles[${index}].afterGap`,
    }),
  };

  // "playbackSpeed" (save/merge flow) and "speed" (editor's in-memory
  // segment shape) are both used across the codebase for the same value;
  // preserve whichever the caller sent rather than forcing one name.
  if (entry.playbackSpeed !== undefined) {
    sanitized.playbackSpeed = sanitizeBoundedNumber(entry.playbackSpeed, {
      fallback: 1.0,
      min: 0.1,
      max: 10,
      label: `subtitles[${index}].playbackSpeed`,
    });
  }
  if (entry.speed !== undefined) {
    sanitized.speed = sanitizeBoundedNumber(entry.speed, {
      fallback: 1.0,
      min: 0.1,
      max: 10,
      label: `subtitles[${index}].speed`,
    });
  }

  // originalText only appears after a translate pass has run once
  // (translate.service.js sets it before re-submission); sanitize it the
  // same way as text when present.
  if (entry.originalText !== undefined) {
    sanitized.originalText = sanitizeSubtitleText(entry.originalText, `subtitles[${index}].originalText`);
  }

  // Pass through any other caller-supplied field, but only if it is a
  // JSON-primitive scalar. Nested objects/arrays/functions have no
  // legitimate purpose on a subtitle entry in this codebase and are
  // dropped rather than propagated into requests we forward externally.
  for (const [key, value] of Object.entries(entry)) {
    if (key in sanitized) continue;
    const type = typeof value;
    if (value === null || type === "string" || type === "number" || type === "boolean") {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

/**
 * Coerces an untrusted request value into a finite number clamped to
 * [min, max], returning `fallback` when it is missing or non-numeric.
 *
 * Used for request-body values that flow into ffmpeg arguments or filter
 * graphs (silence durations, background-audio volume/fades). Bounding them
 * stops a crafted value from turning into a multi-gigabyte render, a
 * pathological CPU loop, or ffmpeg option/filter injection via a string
 * like "1[a];[a]..." interpolated into "-filter_complex".
 *
 * @param {unknown} value
 * @param {{ fallback?: number, min: number, max: number }} bounds
 * @returns {number}
 */
export function clampNumber(value, { fallback = 0, min, max }) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

/**
 * Validates and sanitizes a subtitles array as received from the client
 * (translate, TTS-generation, and subtitle-save request bodies).
 *
 * @param {unknown} subtitles
 * @returns {Array<object>} a new array of sanitized subtitle entries.
 * @throws {SubtitleValidationError}
 */
export function sanitizeSubtitles(subtitles) {
  if (!Array.isArray(subtitles)) {
    throw new SubtitleValidationError("subtitles must be an array");
  }
  if (subtitles.length > MAX_SUBTITLES) {
    throw new SubtitleValidationError("subtitles exceeds maximum allowed count");
  }

  return subtitles.map((entry, index) => sanitizeSubtitleEntry(entry, index));
}
