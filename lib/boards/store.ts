/**
 * Boards store: Excalidraw boards as .excalidraw.md files in the Obsidian vault,
 * under OBSIDIAN_BOARDS_DIR (default "boards", relative to OBSIDIAN_VAULT).
 *
 * Same safety as note write-back (lib/connectors/obsidian-write.ts): the folder
 * must be relative, with no "..", no dot-folders, nothing on the deny-list or in
 * OBSIDIAN_EXCLUDE; symbolic links are refused and every write is atomic.
 * Saves carry the hash of the file the editor loaded; a file changed on disk
 * since then is never overwritten unless the caller says so (force).
 * Images go to <boards>/assets/<file id>.<ext>, linked under ## Embedded Files.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isVaultRelDenied, resolveVaultPath } from '@/lib/connectors/obsidian';
import {
  assertNoTricks,
  assertRawNoteName,
  assertRelAllowed,
  ensureDir,
  inspectExisting,
  isAbsoluteSetting,
  isInside,
  parseRelativeDir,
  sanitizeStem,
  VaultWriteError,
  writeAtomic,
} from '@/lib/connectors/obsidian-write';
import { BOARD_EXT, BoardFormatError, emptyScene, FILE_ID, parseBoard, serializeBoard, type BoardFile, type BoardScene } from '@/lib/boards/format';
import { DEFAULT_BOARD_RULES } from '@/lib/boards/agent';

export const BOARDS_DEFAULT_DIR = 'boards';
export const BOARD_RULES_FILE = '_board-rules.md';
export const BOARD_ASSETS_DIR = 'assets';
/** A board file (scene JSON without images) larger than this is refused. */
export const BOARD_MAX_BYTES = 8 * 1024 * 1024;
export const BOARD_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

const IMAGE_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
const EXT_MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

export class BoardError extends Error {
  readonly code: 'disabled' | 'bad_name' | 'not_found' | 'exists' | 'conflict' | 'too_large' | 'bad_format' | 'io' | 'denied';
  readonly status: number;
  readonly currentHash?: string;
  constructor(message: string, code: BoardError['code'], status: number, currentHash?: string) {
    super(message);
    this.name = 'BoardError';
    this.code = code;
    this.status = status;
    this.currentHash = currentHash;
  }
}

export type BoardsStatus = { enabled: boolean; state: 'connected' | 'not_configured' | 'error'; detail: string; boardsDir?: string };
export type BoardListItem = { name: string; path: string; updatedAt: string; bytes: number };
export type LoadedBoard = { name: string; path: string; hash: string; scene: BoardScene; compressed: boolean; warnings: string[] };

type Target = { vaultReal: string; segments: string[]; boardsDir: string; extra: string };

function fromWriteError(err: unknown, fallback: string): BoardError {
  if (err instanceof BoardError) return err;
  if (err instanceof VaultWriteError) {
    const code = err.code === 'denied' || err.code === 'symlink' ? 'denied' : err.code === 'exists' ? 'exists' : err.code === 'too_large' ? 'too_large' : err.code === 'io' ? 'io' : 'bad_name';
    return new BoardError(err.message, code, err.status);
  }
  return new BoardError(fallback, 'io', 500);
}

function target(env: NodeJS.ProcessEnv): { ok: true; t: Target } | { ok: false; status: BoardsStatus } {
  const found = resolveVaultPath(env.OBSIDIAN_VAULT);
  if (!found.ok) {
    const detail =
      found.reason === 'unset'
        ? 'Boards are off until OBSIDIAN_VAULT points at your Obsidian vault.'
        : found.reason === 'relative'
          ? 'Boards are off until OBSIDIAN_VAULT is an absolute path.'
          : 'Boards are off because the vault folder is not usable.';
    return { ok: false, status: { enabled: false, state: 'not_configured', detail } };
  }
  const raw = env.OBSIDIAN_BOARDS_DIR?.trim() || BOARDS_DEFAULT_DIR;
  const extra = env.OBSIDIAN_EXCLUDE ?? '';
  let segments: string[];
  try {
    segments = parseRelativeDir(raw);
    assertRelAllowed(segments.join('/'), extra);
  } catch {
    return {
      ok: false,
      status: {
        enabled: false,
        state: 'error',
        detail: 'Boards are off because OBSIDIAN_BOARDS_DIR must be a relative folder inside the vault, with no .., absolute path, dot-folder, or deny-listed name.',
      },
    };
  }
  let vaultReal: string;
  try {
    vaultReal = fs.realpathSync(found.path);
  } catch {
    return { ok: false, status: { enabled: false, state: 'error', detail: 'Boards are off because the vault folder could not be resolved.' } };
  }
  return { ok: true, t: { vaultReal, segments, boardsDir: segments.join('/'), extra } };
}

export function boardsStatus(env: NodeJS.ProcessEnv = process.env): BoardsStatus {
  const found = target(env);
  if (!found.ok) return found.status;
  try {
    inspectExisting(found.t.vaultReal, found.t.segments);
  } catch (err) {
    return { enabled: false, state: 'error', detail: err instanceof VaultWriteError && err.code === 'symlink' ? 'Boards are off because the boards folder is a symbolic link.' : 'Boards are off because the boards folder is not usable.' };
  }
  return { enabled: true, state: 'connected', boardsDir: found.t.boardsDir, detail: 'Boards save under ' + found.t.boardsDir + '/ in your vault.' };
}

function requireTarget(env: NodeJS.ProcessEnv): Target {
  const found = target(env);
  if (!found.ok) throw new BoardError(found.status.detail, 'disabled', 400);
  return found.t;
}

/** A board's display name -> its file name. Same rules as a note title: no paths, no dot names, nothing deny-listed. */
export function boardFilename(name: string): { name: string; filename: string } {
  const raw = (name ?? '').trim();
  if (!raw) throw new BoardError('A board name is required.', 'bad_name', 400);
  try {
    assertNoTricks(raw);
    if (raw.includes('/') || raw.includes('..') || isAbsoluteSetting(raw)) throw new BoardError('A board name cannot contain a path.', 'bad_name', 400);
    assertRawNoteName(raw);
    let stem = raw.normalize('NFKC');
    if (stem.toLowerCase().endsWith(BOARD_EXT)) stem = stem.slice(0, -BOARD_EXT.length);
    else if (stem.toLowerCase().endsWith('.md')) stem = stem.slice(0, -3);
    stem = sanitizeStem(stem);
    if (stem.startsWith('_')) throw new BoardError('Board names cannot start with _ (reserved for _board-rules.md).', 'bad_name', 400);
    return { name: stem, filename: stem + BOARD_EXT };
  } catch (err) {
    throw fromWriteError(err, 'That board name is not allowed.');
  }
}

function hashOf(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

function boardDir(t: Target, create: boolean): string {
  if (create) return ensureDir(t.vaultReal, t.segments);
  inspectExisting(t.vaultReal, t.segments);
  const dir = path.resolve(t.vaultReal, ...t.segments);
  if (!fs.existsSync(dir)) throw new BoardError('Board not found.', 'not_found', 404);
  return fs.realpathSync(dir);
}

/** lstat a file inside dir; refuses links and folders. null when missing. */
function statFile(dir: string, filename: string): fs.Stats | null {
  const full = path.resolve(dir, filename);
  if (!isInside(dir, full)) throw new BoardError('That path escapes the boards folder.', 'bad_name', 400);
  let st: fs.Stats;
  try {
    st = fs.lstatSync(full);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new BoardError('The board could not be read.', 'io', 500);
  }
  if (st.isSymbolicLink()) throw new BoardError('Refusing to use a symbolic link.', 'denied', 400);
  if (!st.isFile()) throw new BoardError('That name is a folder.', 'bad_name', 400);
  return st;
}

export function listBoards(env: NodeJS.ProcessEnv = process.env): BoardListItem[] {
  const t = requireTarget(env);
  let dir: string;
  try {
    dir = boardDir(t, false);
  } catch (err) {
    if (err instanceof BoardError && err.code === 'not_found') return [];
    throw fromWriteError(err, 'The boards folder could not be read.');
  }
  const out: BoardListItem[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    if (!entry.name.toLowerCase().endsWith(BOARD_EXT)) continue;
    const rel = t.boardsDir + '/' + entry.name;
    if (isVaultRelDenied(rel, t.extra)) continue;
    const st = fs.lstatSync(path.join(dir, entry.name));
    out.push({ name: entry.name.slice(0, -BOARD_EXT.length), path: rel, updatedAt: st.mtime.toISOString(), bytes: st.size });
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function readText(dir: string, filename: string): { text: string; hash: string } | null {
  const st = statFile(dir, filename);
  if (!st) return null;
  if (st.size > BOARD_MAX_BYTES) throw new BoardError('The board is over the 8 MB cap.', 'too_large', 413);
  const buf = fs.readFileSync(path.resolve(dir, filename));
  return { text: buf.toString('utf8'), hash: hashOf(buf) };
}

/** Resolve an Embedded Files link to a file in the vault: as a vault path, then next to the board, then in assets/. */
function resolveImage(t: Target, dir: string, link: string): string | null {
  const clean = link.replace(/^\/+/, '');
  if (!clean || clean.includes('..') || clean.split('/').some((p) => p.startsWith('.'))) return null;
  const ext = clean.split('.').pop()?.toLowerCase() ?? '';
  if (!EXT_MIME[ext]) return null;
  const candidates = [path.resolve(t.vaultReal, clean), path.resolve(dir, clean), path.resolve(dir, BOARD_ASSETS_DIR, clean)];
  for (const c of candidates) {
    if (!isInside(t.vaultReal, c)) continue;
    const rel = path.relative(t.vaultReal, c).split(path.sep).join('/');
    if (isVaultRelDenied(rel, t.extra)) continue;
    try {
      const st = fs.lstatSync(c);
      if (st.isSymbolicLink() || !st.isFile() || st.size > BOARD_IMAGE_MAX_BYTES) continue;
      if (!isInside(t.vaultReal, fs.realpathSync(c))) continue;
      return c;
    } catch {
      // try the next place
    }
  }
  return null;
}

export function readBoard(name: string, env: NodeJS.ProcessEnv = process.env): LoadedBoard {
  const t = requireTarget(env);
  const { name: stem, filename } = boardFilename(name);
  const rel = t.boardsDir + '/' + filename;
  assertAllowed(rel, t.extra);
  const dir = boardDir(t, false);
  const file = readText(dir, filename);
  if (!file) throw new BoardError('Board not found.', 'not_found', 404);
  let parsed;
  try {
    parsed = parseBoard(file.text);
  } catch (err) {
    throw new BoardError(err instanceof BoardFormatError ? err.message : 'The board could not be read.', 'bad_format', 422);
  }
  const warnings: string[] = [];
  const files: Record<string, BoardFile> = {};
  for (const [id, link] of Object.entries(parsed.embedded)) {
    const found = resolveImage(t, dir, link);
    if (!found) {
      warnings.push('Image ' + link + ' was not found in the vault (or is not a png, jpg, gif or webp).');
      continue;
    }
    const ext = found.split('.').pop()!.toLowerCase();
    const data = fs.readFileSync(found);
    files[id] = { id, mimeType: EXT_MIME[ext]!, dataURL: 'data:' + EXT_MIME[ext] + ';base64,' + data.toString('base64'), created: Date.now() };
  }
  return { name: stem, path: rel, hash: file.hash, scene: { ...parsed.scene, files }, compressed: parsed.compressed, warnings };
}

function assertAllowed(rel: string, extra: string): void {
  try {
    assertRelAllowed(rel, extra);
  } catch (err) {
    throw fromWriteError(err, 'That path is not allowed.');
  }
}

export function createBoard(name: string, env: NodeJS.ProcessEnv = process.env): { name: string; path: string; hash: string } {
  const t = requireTarget(env);
  const { name: stem, filename } = boardFilename(name);
  const rel = t.boardsDir + '/' + filename;
  assertAllowed(rel, t.extra);
  const content = serializeBoard(emptyScene());
  try {
    const dir = ensureDir(t.vaultReal, t.segments);
    writeAtomic(dir, filename, content, false);
  } catch (err) {
    if (err instanceof VaultWriteError && err.code === 'exists') throw new BoardError('A board with that name already exists.', 'exists', 409);
    throw fromWriteError(err, 'The board could not be created.');
  }
  return { name: stem, path: rel, hash: hashOf(content) };
}

function dataUrlBytes(file: BoardFile): { ext: string; bytes: Buffer } | null {
  const m = /^data:([a-z/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(file.dataURL ?? '');
  if (!m) return null;
  const ext = IMAGE_EXT[m[1]!.toLowerCase()];
  if (!ext) return null;
  const bytes = Buffer.from(m[2]!, 'base64');
  if (bytes.length === 0 || bytes.length > BOARD_IMAGE_MAX_BYTES) return null;
  return { ext, bytes };
}

export type SaveInput = { scene: BoardScene; baseHash: string | null; force?: boolean };

/**
 * Save a board. baseHash is the hash the editor loaded (or the last save
 * returned). A different file on disk is a conflict unless force is set.
 */
export function saveBoard(name: string, input: SaveInput, env: NodeJS.ProcessEnv = process.env): { name: string; path: string; hash: string; warnings: string[] } {
  const t = requireTarget(env);
  const { name: stem, filename } = boardFilename(name);
  const rel = t.boardsDir + '/' + filename;
  assertAllowed(rel, t.extra);
  let dir: string;
  try {
    dir = ensureDir(t.vaultReal, t.segments);
  } catch (err) {
    throw fromWriteError(err, 'The board could not be saved.');
  }
  const current = readText(dir, filename);
  if (!input.force) {
    if (!current) throw new BoardError('This board was deleted or renamed on disk since you opened it.', 'conflict', 409);
    if (current.hash !== input.baseHash) throw new BoardError('This board changed on disk since you opened it.', 'conflict', 409, current.hash);
  }

  // Keep links the file already had (images placed in Obsidian), add new images under assets/.
  let existingLinks: Record<string, string> = {};
  if (current) {
    try {
      existingLinks = parseBoard(current.text).embedded;
    } catch {
      existingLinks = {};
    }
  }
  const warnings: string[] = [];
  const usedIds = new Set(
    input.scene.elements.filter((e) => !e.isDeleted && e.type === 'image' && typeof e.fileId === 'string').map((e) => e.fileId as string),
  );
  const embedded: Record<string, string> = {};
  for (const id of usedIds) {
    if (!FILE_ID.test(id)) continue;
    if (existingLinks[id]) {
      embedded[id] = existingLinks[id]!;
      continue;
    }
    const file = input.scene.files?.[id];
    const data = file ? dataUrlBytes(file) : null;
    if (!data) {
      warnings.push('An image could not be saved (only png, jpg, gif and webp up to 10 MB are kept).');
      continue;
    }
    const assetName = id + '.' + data.ext;
    const assetRel = t.boardsDir + '/' + BOARD_ASSETS_DIR + '/' + assetName;
    try {
      assertRelAllowed(assetRel, t.extra);
      const assetDir = ensureDir(t.vaultReal, [...t.segments, BOARD_ASSETS_DIR]);
      // Excalidraw file ids are content hashes: an existing file is the same image.
      if (!statFile(assetDir, assetName)) writeAtomic(assetDir, assetName, data.bytes, false);
      embedded[id] = assetRel;
    } catch (err) {
      if (err instanceof VaultWriteError && err.code === 'exists') embedded[id] = assetRel;
      else warnings.push('An image could not be saved to the vault.');
    }
  }

  const content = serializeBoard(input.scene, embedded);
  if (Buffer.byteLength(content, 'utf8') > BOARD_MAX_BYTES) throw new BoardError('The board is over the 8 MB cap.', 'too_large', 413);
  try {
    writeAtomic(dir, filename, content, true);
  } catch (err) {
    throw fromWriteError(err, 'The board could not be saved.');
  }
  return { name: stem, path: rel, hash: hashOf(content), warnings };
}

export function renameBoard(from: string, to: string, env: NodeJS.ProcessEnv = process.env): { name: string; path: string } {
  const t = requireTarget(env);
  const a = boardFilename(from);
  const b = boardFilename(to);
  assertAllowed(t.boardsDir + '/' + a.filename, t.extra);
  assertAllowed(t.boardsDir + '/' + b.filename, t.extra);
  const dir = boardDir(t, false);
  if (!statFile(dir, a.filename)) throw new BoardError('Board not found.', 'not_found', 404);
  if (a.filename === b.filename) return { name: b.name, path: t.boardsDir + '/' + b.filename };
  // link + unlink: never replaces a board that already has the new name
  try {
    fs.linkSync(path.resolve(dir, a.filename), path.resolve(dir, b.filename));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') throw new BoardError('A board with that name already exists.', 'exists', 409);
    throw new BoardError('The board could not be renamed.', 'io', 500);
  }
  fs.unlinkSync(path.resolve(dir, a.filename));
  return { name: b.name, path: t.boardsDir + '/' + b.filename };
}

/** Delete one board file. Its images stay in assets/ (other boards may use them). */
export function deleteBoard(name: string, env: NodeJS.ProcessEnv = process.env): void {
  const t = requireTarget(env);
  const { filename } = boardFilename(name);
  assertAllowed(t.boardsDir + '/' + filename, t.extra);
  const dir = boardDir(t, false);
  if (!statFile(dir, filename)) throw new BoardError('Board not found.', 'not_found', 404);
  try {
    fs.unlinkSync(path.resolve(dir, filename));
  } catch {
    throw new BoardError('The board could not be deleted.', 'io', 500);
  }
}

/** The rules note from the vault, or the built-in default. */
export function readBoardRules(env: NodeJS.ProcessEnv = process.env): { source: 'vault' | 'default'; path?: string; text: string } {
  const found = target(env);
  if (!found.ok) return { source: 'default', text: DEFAULT_BOARD_RULES };
  const t = found.t;
  const rel = t.boardsDir + '/' + BOARD_RULES_FILE;
  try {
    assertRelAllowed(rel, t.extra);
    inspectExisting(t.vaultReal, t.segments);
    const dir = path.resolve(t.vaultReal, ...t.segments);
    if (!fs.existsSync(dir)) return { source: 'default', text: DEFAULT_BOARD_RULES };
    const st = statFile(fs.realpathSync(dir), BOARD_RULES_FILE);
    if (!st || st.size > 256 * 1024) return { source: 'default', text: DEFAULT_BOARD_RULES };
    const text = fs.readFileSync(path.resolve(fs.realpathSync(dir), BOARD_RULES_FILE), 'utf8');
    if (!text.trim()) return { source: 'default', text: DEFAULT_BOARD_RULES };
    return { source: 'vault', path: rel, text };
  } catch {
    return { source: 'default', text: DEFAULT_BOARD_RULES };
  }
}
