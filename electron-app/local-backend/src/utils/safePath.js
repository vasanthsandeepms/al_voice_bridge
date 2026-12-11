import fs from "fs";
import path from "path";

// Every caller in this codebase passes a bare filename (no subdirectories) as
// `input`/`name`. Refusing separators outright — rather than trying to
// "clean" a multi-segment path — is what makes the later boundary check
// meaningful: a single path segment joined onto a trusted base directory
// cannot itself climb back out of that directory.
const FORBIDDEN_CHARS_RE = /[\u0000-\u001f\/\\]/; // NUL/control chars + both separator styles
const DRIVE_LETTER_RE = /^[a-zA-Z]:/; // "C:", "C:foo" (drive-relative), "C:\..."
const MAX_SEGMENT_LENGTH = 255; // conventional filesystem filename limit

class PathSecurityError extends Error {
  constructor(message) {
    super(message);
    this.name = "PathSecurityError";
  }
}

/**
 * Validates that `value` is safe to use as a single path segment (a bare
 * filename, not a path). Throws PathSecurityError on any violation instead
 * of trying to repair the input, so callers fail closed.
 */
function assertSafeSegment(value, label = "input") {
  if (value === null || value === undefined) {
    throw new PathSecurityError(`${label} is required`);
  }
  if (typeof value !== "string") {
    throw new PathSecurityError(`${label} must be a string`);
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    throw new PathSecurityError(`${label} must not be empty`);
  }
  if (trimmed.length > MAX_SEGMENT_LENGTH) {
    throw new PathSecurityError(`${label} exceeds maximum length`);
  }
  if (trimmed.includes("\u0000")) {
    throw new PathSecurityError(`${label} contains a NUL byte`);
  }
  if (trimmed === "." || trimmed === "..") {
    throw new PathSecurityError(`${label} must not be "." or ".."`);
  }
  if (DRIVE_LETTER_RE.test(trimmed)) {
    throw new PathSecurityError(`${label} must not contain a drive letter`);
  }
  if (path.isAbsolute(trimmed) || trimmed.startsWith("\\\\") || trimmed.startsWith("//")) {
    throw new PathSecurityError(`${label} must not be an absolute path`);
  }
  if (FORBIDDEN_CHARS_RE.test(trimmed)) {
    // Catches "/", "\", "..\\", "../", and any control character in one
    // sweep. Because separators are banned outright, "..", "../.." etc. can
    // never survive to become a real traversal sequence.
    throw new PathSecurityError(`${label} contains a path separator or control character`);
  }

  return trimmed;
}

/**
 * Resolves `realpathSync.native` on a path that may not exist yet by
 * walking up to the nearest ancestor that does exist, canonicalizing that
 * ancestor, and re-attaching the remaining (already-validated, separator
 * free) segment. This defeats a symlinked base/ancestor directory that
 * would otherwise silently redirect a *new* file/dir outside the intended
 * root, while still allowing legitimate "create a new file" calls to work
 * before the file exists.
 */
function canonicalizeForWrite(candidate, resolvedBase) {
  if (fs.existsSync(candidate)) {
    // Target already exists (file or directory) — safe to canonicalize
    // directly; this also defeats the case where `candidate` itself is a
    // symlink planted inside the base directory pointing elsewhere.
    return fs.realpathSync.native(candidate);
  }

  // `input` is guaranteed to be a single path segment (see
  // assertSafeSegment), so the parent of `candidate` is always exactly
  // `resolvedBase` — there is no deeper ancestor chain to walk for the
  // callers in this codebase. We still canonicalize the base defensively
  // in case it is itself a symlink.
  const parent = path.dirname(candidate);
  if (fs.existsSync(parent)) {
    const realParent = fs.realpathSync.native(parent);
    return path.join(realParent, path.basename(candidate));
  }

  // Base directory does not exist yet (e.g. first request before any
  // upload/output directory has been created). Nothing to canonicalize
  // against; fall back to the already-boundary-checked resolved path.
  return candidate;
}

/**
 * Resolves `input` (a bare filename) inside `baseDir`, guaranteeing the
 * result cannot escape `baseDir` via "..", absolute paths, drive letters,
 * or symlink tricks.
 *
 * @param {string} baseDir - trusted, developer-controlled directory (e.g. "uploads", "outputs").
 * @param {string} input - untrusted, request-derived filename.
 * @returns {string} absolute, canonicalized path guaranteed to live inside baseDir.
 * @throws {PathSecurityError} if input is unsafe or would escape baseDir.
 */
export function safeResolve(baseDir, input) {
  if (typeof baseDir !== "string" || baseDir.trim().length === 0) {
    throw new PathSecurityError("baseDir must be a non-empty string");
  }

  const safeInput = assertSafeSegment(input, "input");

  // Canonicalize the base directory itself first (if it exists) so the
  // boundary check below is comparing real paths on both sides — a base
  // directory that is itself a symlink shouldn't be able to smuggle a
  // caller into trusting the wrong root.
  const resolvedBaseRaw = path.resolve(baseDir);
  const resolvedBase = fs.existsSync(resolvedBaseRaw)
    ? fs.realpathSync.native(resolvedBaseRaw)
    : resolvedBaseRaw;

  const candidate = path.resolve(resolvedBase, safeInput);

  // Boundary check with an explicit trailing separator so that a sibling
  // directory whose name merely starts with the same characters (e.g.
  // "outputs-evil" vs "outputs") cannot pass a plain startsWith() check.
  const baseWithSep = resolvedBase.endsWith(path.sep) ? resolvedBase : resolvedBase + path.sep;
  if (candidate !== resolvedBase && !candidate.startsWith(baseWithSep)) {
    throw new PathSecurityError("Resolved path escapes the base directory");
  }

  const canonical = canonicalizeForWrite(candidate, resolvedBase);

  // Re-check the boundary after canonicalization: this is what actually
  // catches symlink traversal (an existing entry inside baseDir whose
  // realpath points outside it).
  const stillInside = canonical === resolvedBase || canonical.startsWith(baseWithSep);
  if (!stillInside) {
    throw new PathSecurityError("Resolved path escapes the base directory via a symlink");
  }

  return canonical;
}

/**
 * Resolve a request-supplied filename to an absolute path **by indirection**:
 * the returned path is built only from (a) developer constants and
 * (b) entries actually present in `baseDir`, as reported by the operating
 * system via fs.readdirSync(). The untrusted `requestedName` is used solely
 * in an equality comparison against that server-controlled list — it never
 * reaches path.join()/path.resolve() or any fs sink.
 *
 * This is the "create a list of legitimate values from which the user must
 * select" pattern: the list is the real directory listing. A traversal
 * payload ("../../etc/passwd"), an absolute path, a drive letter, a symlink
 * name, etc. simply will not equal any real entry and is rejected.
 *
 * @param {string} baseDir - trusted directory ("uploads" | "outputs" | ...).
 * @param {string} requestedName - untrusted, request-derived filename.
 * @returns {string} absolute canonical path to an existing regular file in baseDir.
 * @throws {PathSecurityError}
 */
export function resolveExistingFile(baseDir, requestedName) {
  if (typeof baseDir !== "string" || baseDir.trim().length === 0) {
    throw new PathSecurityError("baseDir must be a non-empty string");
  }

  // Shape check first so obviously hostile input never even triggers a
  // directory scan. (Also keeps the comparison below cheap.)
  const wanted = assertSafeSegment(requestedName, "filename");

  const realBase = fs.realpathSync.native(path.resolve(baseDir));

  // Server-controlled candidate set. withFileTypes lets us reject anything
  // that is not a plain file (directories, symlinks, sockets, ...).
  const entries = fs.readdirSync(realBase, { withFileTypes: true });
  const match = entries.find((entry) => entry.isFile() && entry.name === wanted);
  if (!match) {
    throw new PathSecurityError("Requested file does not exist in the base directory");
  }

  // `match.name` comes from readdirSync(), not from the request.
  const resolved = path.join(realBase, match.name);

  // Belt and suspenders: confirm the realpath is still inside the base.
  const canonical = fs.realpathSync.native(resolved);
  const baseWithSep = realBase.endsWith(path.sep) ? realBase : realBase + path.sep;
  if (canonical !== resolved && !canonical.startsWith(baseWithSep)) {
    throw new PathSecurityError("Resolved path escapes the base directory");
  }
  return canonical;
}

// Extensions we are willing to synthesize an output name for.
const DERIVABLE_OUTPUT_EXT_RE = /^\.[a-z0-9]{1,5}$/;

/**
 * Build an output path for a NEW file whose name is derived from an
 * existing file, again by indirection. `sourceName` (untrusted) is matched
 * against the real listing of `sourceBaseDir`; the stem of the matched
 * entry (server-controlled) is combined with `newExtension` (a developer
 * constant) and placed in `targetBaseDir` (a developer constant).
 *
 * Nothing request-derived is ever concatenated into the returned path.
 *
 * @param {string} sourceBaseDir  trusted dir the source file lives in.
 * @param {string} sourceName     untrusted name of an existing source file.
 * @param {string} targetBaseDir  trusted dir the new file should be written to.
 * @param {string} newExtension   e.g. ".srt" (leading dot, lowercase).
 * @returns {string} absolute path inside targetBaseDir.
 * @throws {PathSecurityError}
 */
export function deriveOutputPath(sourceBaseDir, sourceName, targetBaseDir, newExtension) {
  if (typeof newExtension !== "string" || !DERIVABLE_OUTPUT_EXT_RE.test(newExtension)) {
    throw new PathSecurityError("newExtension must look like \".srt\"");
  }
  if (typeof targetBaseDir !== "string" || targetBaseDir.trim().length === 0) {
    throw new PathSecurityError("targetBaseDir must be a non-empty string");
  }

  // resolveExistingFile does the indirection + validation; we only keep the
  // basename of its (server-derived) result.
  const sourceRealPath = resolveExistingFile(sourceBaseDir, sourceName);
  const stem = path.basename(sourceRealPath, path.extname(sourceRealPath));

  const realTarget = fs.realpathSync.native(path.resolve(targetBaseDir));
  const outPath = path.join(realTarget, `${stem}${newExtension}`);

  const targetWithSep = realTarget.endsWith(path.sep) ? realTarget : realTarget + path.sep;
  if (!outPath.startsWith(targetWithSep)) {
    throw new PathSecurityError("Derived output path escapes the target directory");
  }
  return outPath;
}

/**
 * Returns a job identifier (the extension-less stem) for an existing source
 * file, chosen by indirection against the real directory listing. The
 * returned string originates from fs.readdirSync(), so callers may safely
 * concatenate it into temp/output directory names without the value being
 * request-tainted.
 *
 * @param {string} sourceBaseDir trusted dir the file lives in.
 * @param {string} sourceName    untrusted name of an existing file.
 * @returns {string} filesystem-safe stem taken from the matched entry.
 */
export function deriveJobId(sourceBaseDir, sourceName) {
  const sourceRealPath = resolveExistingFile(sourceBaseDir, sourceName);
  return path.basename(sourceRealPath, path.extname(sourceRealPath));
}

/**
 * Validates/returns a bare filename or job identifier derived from request
 * input (e.g. the "name" component pulled out of an uploaded video's
 * filename). Used anywhere a value is joined onto a trusted directory
 * later via path.join/path.resolve rather than through safeResolve
 * directly (e.g. building a jobId-based temp directory name).
 *
 * This function REJECTS rather than rewrites unsafe input: callers use it
 * as a security boundary and already treat a thrown error as "respond with
 * 400", so silently rewriting a dangerous value into a different-looking
 * "safe" one would be a silent behavior change, not a fix.
 *
 * @param {string} name
 * @returns {string} the trimmed, validated name — unchanged from the input
 *   other than surrounding-whitespace trimming.
 * @throws {PathSecurityError}
 */
export function sanitizeFilename(name) {
  return assertSafeSegment(name, "filename");
}

// Characters that are illegal (or unwise) in filenames on at least one of
// Windows/macOS/Linux, per the common cross-platform reserved-character
// list. Anything in this set is replaced rather than the whole upload
// rejected, since sanitizeUploadName deals with arbitrary user-chosen
// original filenames rather than a security-critical identifier.
const UPLOAD_REPLACE_RE = /[\u0000-\u001f<>:"/\\|?*]/g;
const LEADING_DOTS_DASHES_RE = /^[.\-]+/;
const COLLAPSE_UNDERSCORES_RE = /_{2,}/g;
const MAX_UPLOAD_NAME_LENGTH = 200; // leaves room for the `${Date.now()}-` prefix callers add

/**
 * Normalizes a user-supplied original upload filename (e.g.
 * `req.file.originalname` from multer) into a value that is safe to use as
 * a filesystem path segment, while preserving the readable part of the
 * name wherever possible.
 *
 * Unlike sanitizeFilename, this normalizes (replaces disallowed
 * characters) instead of rejecting outright, because the input here is a
 * cosmetic, user-chosen display name, not a value that gates access to a
 * specific server-side resource. It only throws if nothing safe is left
 * after normalization.
 *
 * @param {string} originalName
 * @returns {string}
 * @throws {PathSecurityError}
 */
export function sanitizeUploadName(originalName) {
  if (originalName === null || originalName === undefined) {
    throw new PathSecurityError("originalName is required");
  }
  if (typeof originalName !== "string") {
    throw new PathSecurityError("originalName must be a string");
  }

  // Strip any directory component a browser/client might have included
  // (path.basename also collapses ".."/"." components in its own segment).
  let name = path.basename(originalName.trim());

  if (name.length === 0) {
    throw new PathSecurityError("originalName must not be empty");
  }

  name = name
    .replace(UPLOAD_REPLACE_RE, "_")
    .replace(LEADING_DOTS_DASHES_RE, "") // avoid hidden files / option-injection-looking names
    .replace(COLLAPSE_UNDERSCORES_RE, "_")
    .slice(0, MAX_UPLOAD_NAME_LENGTH);

  if (name.length === 0 || name === "_") {
    // Every character in the original name was disallowed — nothing
    // legitimate survives normalization, so fail rather than hand back a
    // degenerate/empty name.
    throw new PathSecurityError("originalName contains no safe characters");
  }

  return name;
}
