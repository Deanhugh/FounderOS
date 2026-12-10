import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isVaultRelDenied, resolveVaultPath, VAULT_MAX_BYTES } from '@/lib/connectors/obsidian';
import { notifyHvosBrain } from '@/lib/connectors/hvos-brain';

/**
 * Write markdown back into the Obsidian vault, only under OBSIDIAN_WRITE_DIR
 * (a path relative to OBSIDIAN_VAULT). Unset, or a vault that is not configured,
 * means write-back is off. The built-in secrets deny-list (plus OBSIDIAN_EXCLUDE)
 * is the same predicate the reader uses. Dot files, dot folders, symbolic links,
 * and anything that is not a .md file are refused. Nothing here logs note text.
 */

const EXCL = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW;

export class VaultWriteError extends Error {
  readonly code: 'disabled' | 'bad_path' | 'symlink' | 'denied' | 'exists' | 'too_large' | 'not_md' | 'io';
  readonly status: number;
  readonly path?: string;
  readonly suggested?: string;
  readonly suggestedFilename?: string;

  constructor(
    message: string,
    code: VaultWriteError['code'],
    status: number,
    extra?: { path?: string; suggested?: string; suggestedFilename?: string },
  ) {
    super(message);
    this.name = 'VaultWriteError';
    this.code = code;
    this.status = status;
    this.path = extra?.path;
    this.suggested = extra?.suggested;
    this.suggestedFilename = extra?.suggestedFilename;
  }
}

export type VaultWriteStatus = {
  enabled: boolean;
  state: 'connected' | 'not_configured' | 'error';
  detail: string;
  writeDir?: string;
};

export type VaultWriteInput = {
  title?: string;
  filename?: string;
  content: string;
  subdir?: string;
  overwrite?: boolean;
  env?: NodeJS.ProcessEnv;
};

const OFF_VAULT = 'Write-back is off until OBSIDIAN_VAULT is configured.';
const OFF_DIR = 'Write-back is off. Set OBSIDIAN_WRITE_DIR to a folder inside the vault, for example Second Brain.';

function envOf(env?: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return env ?? process.env;
}

export function assertNoTricks(raw: string): void {
  if (raw.includes('\0') || raw.includes('\\') || raw.includes('%') || /[\u0000-\u001f]/.test(raw)) {
    throw new VaultWriteError('That path is not allowed.', 'bad_path', 400);
  }
}

export function isAbsoluteSetting(raw: string): boolean {
  if (raw.startsWith('~') || raw.startsWith('/') || raw.startsWith('\\')) return true;
  return path.posix.isAbsolute(raw) || path.win32.isAbsolute(raw) || /^[a-zA-Z]:/.test(raw);
}

/** Relative folder segments. Rejects absolute paths, `..`, dot-segments, and encoding tricks. */
export function parseRelativeDir(raw: string): string[] {
  assertNoTricks(raw);
  const trimmed = raw.trim();
  if (!trimmed) throw new VaultWriteError('That path is not allowed.', 'bad_path', 400);
  if (isAbsoluteSetting(trimmed)) {
    throw new VaultWriteError('That path must stay inside the write folder. Absolute paths are refused.', 'bad_path', 400);
  }
  const norm = trimmed.replace(/^\/+|\/+$/g, '');
  if (!norm || isAbsoluteSetting(norm)) {
    throw new VaultWriteError('That path must stay inside the write folder. Absolute paths are refused.', 'bad_path', 400);
  }
  const parts = norm.split('/');
  for (const part of parts) {
    if (!part || part === '.' || part === '..' || part.startsWith('.')) {
      throw new VaultWriteError('That path is not allowed.', 'bad_path', 400);
    }
  }
  return parts;
}

export function assertRelAllowed(rel: string, extra: string): void {
  const parts = rel.split('/').filter(Boolean);
  if (parts.length === 0) throw new VaultWriteError('That path is not allowed.', 'bad_path', 400);
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    if (part.startsWith('.') || part === '..' || part === '.') {
      throw new VaultWriteError('Dot files and dot folders cannot be written.', 'denied', 400);
    }
    const prefix = parts.slice(0, i + 1).join('/');
    if (isVaultRelDenied(prefix, extra) || isVaultRelDenied(`${prefix}/`, extra)) {
      throw new VaultWriteError('That path is on the vault deny-list.', 'denied', 400);
    }
  }
}

export function sanitizeStem(raw: string): string {
  const stem = raw.normalize('NFKC').replace(/[^\p{L}\p{N} _()'’-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!stem || stem.startsWith('.') || stem === '.' || stem === '..' || stem.includes('..')) {
    throw new VaultWriteError('The file name is not a safe .md name.', 'bad_path', 400);
  }
  return stem;
}

/** Refuse the name the caller sent, before sanitizing could turn `.env.md` into `env.md`. */
export function assertRawNoteName(raw: string): void {
  const normalized = raw.normalize('NFKC');
  if (normalized.startsWith('.') || normalized.split('/').some((part) => part.startsWith('.'))) {
    throw new VaultWriteError('Dot files and dot folders cannot be written.', 'denied', 400);
  }
  const base = normalized.split('/').pop() ?? normalized;
  if (isVaultRelDenied(normalized, '') || isVaultRelDenied(base, '')) {
    throw new VaultWriteError('That path is on the vault deny-list.', 'denied', 400);
  }
}

export function noteFilename(input: { title?: string; filename?: string }): string {
  const filename = input.filename?.trim();
  if (filename) {
    assertNoTricks(filename);
    if (filename.includes('/') || filename.includes('..') || isAbsoluteSetting(filename)) {
      throw new VaultWriteError('The file name must be a single .md name inside the write folder.', 'bad_path', 400);
    }
    assertRawNoteName(filename);
    const normalized = filename.normalize('NFKC');
    if (!normalized.toLowerCase().endsWith('.md')) {
      throw new VaultWriteError('Only .md files can be saved.', 'not_md', 400);
    }
    return `${sanitizeStem(normalized.slice(0, -3))}.md`;
  }
  const title = input.title?.trim();
  if (!title) throw new VaultWriteError('A title or filename is required.', 'bad_path', 400);
  assertNoTricks(title);
  if (title.includes('/') || title.includes('..') || isAbsoluteSetting(title)) {
    throw new VaultWriteError('The title cannot contain a path.', 'bad_path', 400);
  }
  assertRawNoteName(title);
  const normalized = title.normalize('NFKC');
  const stem = normalized.toLowerCase().endsWith('.md') ? normalized.slice(0, -3) : normalized;
  return `${sanitizeStem(stem)}.md`;
}

export function isInside(root: string, candidate: string): boolean {
  const rel = path.relative(root, path.resolve(candidate));
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}

export function ensureDir(vaultReal: string, segments: string[]): string {
  let dir = vaultReal;
  for (const seg of segments) {
    const next = path.resolve(dir, seg);
    if (!isInside(vaultReal, next)) {
      throw new VaultWriteError('That path escapes the vault.', 'bad_path', 400);
    }
    let st: fs.Stats | null = null;
    try {
      st = fs.lstatSync(next);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw new VaultWriteError('The note could not be written.', 'io', 500);
    }
    if (st?.isSymbolicLink()) throw new VaultWriteError('Refusing to write through a symbolic link.', 'symlink', 400);
    if (st && !st.isDirectory()) throw new VaultWriteError('The write folder is not a directory.', 'bad_path', 400);
    if (!st) {
      try {
        fs.mkdirSync(next, { mode: 0o755 });
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw new VaultWriteError('The note could not be written.', 'io', 500);
      }
      let created: fs.Stats;
      try {
        created = fs.lstatSync(next);
      } catch {
        throw new VaultWriteError('The note could not be written.', 'io', 500);
      }
      if (created.isSymbolicLink() || !created.isDirectory()) {
        throw new VaultWriteError('Refusing to write through a symbolic link.', 'symlink', 400);
      }
    }
    let real: string;
    try {
      real = fs.realpathSync(next);
    } catch {
      throw new VaultWriteError('The note could not be written.', 'io', 500);
    }
    if (!isInside(vaultReal, real)) throw new VaultWriteError('That path escapes the vault.', 'bad_path', 400);
    dir = real;
  }
  return dir;
}

/** Walk existing ancestors without creating them. Missing tail is fine. */
export function inspectExisting(vaultReal: string, segments: string[]): void {
  let dir = vaultReal;
  for (const seg of segments) {
    const next = path.resolve(dir, seg);
    if (!isInside(vaultReal, next)) throw new VaultWriteError('That path escapes the vault.', 'bad_path', 400);
    let st: fs.Stats;
    try {
      st = fs.lstatSync(next);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw new VaultWriteError('The write folder could not be read.', 'io', 500);
    }
    if (st.isSymbolicLink()) throw new VaultWriteError('Refusing to write through a symbolic link.', 'symlink', 400);
    if (!st.isDirectory()) throw new VaultWriteError('The write folder is not a directory.', 'bad_path', 400);
    let real: string;
    try {
      real = fs.realpathSync(next);
    } catch {
      throw new VaultWriteError('The write folder could not be read.', 'io', 500);
    }
    if (!isInside(vaultReal, real)) throw new VaultWriteError('That path escapes the vault.', 'bad_path', 400);
    dir = real;
  }
}

function suggestName(dir: string, filename: string, relDir: string, extra: string): { suggested: string; suggestedFilename: string } | undefined {
  const stem = filename.slice(0, -3);
  for (let n = 2; n <= 50; n++) {
    const candidate = `${stem}-${n}.md`;
    const rel = `${relDir}/${candidate}`;
    try {
      assertRelAllowed(rel, extra);
    } catch {
      continue;
    }
    try {
      fs.lstatSync(path.join(dir, candidate));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return { suggested: rel, suggestedFilename: candidate };
    }
  }
  return undefined;
}

function fsyncDirectory(dir: string): void {
  let fd: number | undefined;
  try {
    fd = fs.openSync(dir, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    fs.fsyncSync(fd);
  } catch {
    // Directory fsync is best-effort. The file fsync already happened.
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

/** Atomic write inside `dir` (temp file, fsync, rename). Exported for the Boards store, which also writes image bytes. */
export function writeAtomic(dir: string, filename: string, content: string | Buffer, overwrite: boolean): void {
  const dest = path.resolve(dir, filename);
  const tmp = path.resolve(dir, `${filename}.${randomBytes(9).toString('hex')}.tmp`);
  if (!isInside(dir, dest) || !isInside(dir, tmp)) {
    throw new VaultWriteError('That path escapes the write folder.', 'bad_path', 400);
  }

  let destStat: fs.Stats | null = null;
  try {
    destStat = fs.lstatSync(dest);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw new VaultWriteError('The note could not be written.', 'io', 500);
  }
  if (destStat?.isSymbolicLink()) throw new VaultWriteError('Refusing to write through a symbolic link.', 'symlink', 400);
  if (destStat && !destStat.isFile()) throw new VaultWriteError('That name is already a folder.', 'bad_path', 400);
  if (destStat && !overwrite) {
    throw new VaultWriteError('A note with that name already exists.', 'exists', 409);
  }

  const parent = fs.lstatSync(dir);
  if (parent.isSymbolicLink() || !parent.isDirectory()) {
    throw new VaultWriteError('Refusing to write through a symbolic link.', 'symlink', 400);
  }

  let fd: number | undefined;
  try {
    fd = fs.openSync(tmp, EXCL, 0o644);
    const buf = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
    let off = 0;
    while (off < buf.length) {
      const n = fs.writeSync(fd, buf, off, buf.length - off);
      if (n <= 0) throw new VaultWriteError('The note could not be written.', 'io', 500);
      off += n;
    }
    fs.fsyncSync(fd);
  } catch (err) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
      fd = undefined;
    }
    try {
      fs.unlinkSync(tmp);
    } catch {
      // ignore
    }
    if (err instanceof VaultWriteError) throw err;
    throw new VaultWriteError('The note could not be written.', 'io', 500);
  }
  try {
    fs.closeSync(fd!);
  } catch {
    // already closed
  }

  let claimed = false;
  try {
    if (!overwrite) {
      let claim: number;
      try {
        claim = fs.openSync(dest, EXCL, 0o644);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        try {
          fs.unlinkSync(tmp);
        } catch {
          // ignore
        }
        if (code === 'EEXIST') throw new VaultWriteError('A note with that name already exists.', 'exists', 409);
        throw new VaultWriteError('The note could not be written.', 'io', 500);
      }
      claimed = true;
      fs.closeSync(claim);
    } else {
      try {
        const again = fs.lstatSync(dest);
        if (again.isSymbolicLink()) throw new VaultWriteError('Refusing to write through a symbolic link.', 'symlink', 400);
        if (!again.isFile()) throw new VaultWriteError('That name is already a folder.', 'bad_path', 400);
      } catch (err) {
        if (err instanceof VaultWriteError) throw err;
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw new VaultWriteError('The note could not be written.', 'io', 500);
      }
    }
    fs.renameSync(tmp, dest);
  } catch (err) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      // tmp was already renamed or removed
    }
    if (claimed) {
      try {
        const st = fs.lstatSync(dest);
        if (st.isFile() && st.size === 0) fs.unlinkSync(dest);
      } catch {
        // ignore
      }
    }
    if (err instanceof VaultWriteError) throw err;
    throw new VaultWriteError('The note could not be written.', 'io', 500);
  }
  fsyncDirectory(dir);

  let finalStat: fs.Stats;
  try {
    finalStat = fs.lstatSync(dest);
  } catch {
    throw new VaultWriteError('The note could not be written.', 'io', 500);
  }
  if (finalStat.isSymbolicLink() || !finalStat.isFile()) {
    throw new VaultWriteError('Refusing to write through a symbolic link.', 'symlink', 400);
  }
}

function configuredTarget(env: NodeJS.ProcessEnv):
  | { ok: false; status: VaultWriteStatus }
  | { ok: true; vaultReal: string; writeDir: string; segments: string[]; extra: string } {
  const found = resolveVaultPath(env.OBSIDIAN_VAULT);
  if (!found.ok) {
    const detail =
      found.reason === 'unset'
        ? OFF_VAULT
        : found.reason === 'relative'
          ? 'Write-back is off until OBSIDIAN_VAULT is an absolute path.'
          : 'Write-back is off because the vault folder is not usable.';
    return { ok: false, status: { enabled: false, state: 'not_configured', detail } };
  }
  const rawDir = env.OBSIDIAN_WRITE_DIR?.trim() ?? '';
  if (!rawDir) return { ok: false, status: { enabled: false, state: 'not_configured', detail: OFF_DIR } };

  let segments: string[];
  try {
    segments = parseRelativeDir(rawDir);
  } catch (err) {
    const detail = err instanceof VaultWriteError ? settingDetail(err) : 'OBSIDIAN_WRITE_DIR is not a usable folder.';
    return { ok: false, status: { enabled: false, state: 'error', detail } };
  }
  const writeDir = segments.join('/');
  const extra = env.OBSIDIAN_EXCLUDE ?? '';
  try {
    assertRelAllowed(writeDir, extra);
  } catch (err) {
    const detail = err instanceof VaultWriteError ? settingDetail(err) : 'OBSIDIAN_WRITE_DIR is not a usable folder.';
    return { ok: false, status: { enabled: false, state: 'error', detail } };
  }
  let vaultReal: string;
  try {
    vaultReal = fs.realpathSync(found.path);
  } catch {
    return { ok: false, status: { enabled: false, state: 'error', detail: 'Write-back is off because the vault folder could not be resolved.' } };
  }
  return { ok: true, vaultReal, writeDir, segments, extra };
}

function settingDetail(err: VaultWriteError): string {
  if (err.code === 'denied') return 'Write-back is off because OBSIDIAN_WRITE_DIR is on the vault deny-list or is a dot-folder.';
  if (err.code === 'symlink') return 'Write-back is off because the write folder is a symbolic link.';
  return 'Write-back is off because OBSIDIAN_WRITE_DIR must be a relative folder inside the vault, with no .., absolute path, or dot-folder.';
}

export function vaultWriteStatus(env: NodeJS.ProcessEnv = process.env): VaultWriteStatus {
  try {
    const target = configuredTarget(env);
    if (!target.ok) return target.status;
    inspectExisting(target.vaultReal, target.segments);
    return {
      enabled: true,
      state: 'connected',
      writeDir: target.writeDir,
      detail: `Write-back is on. Notes save under ${target.writeDir}/.`,
    };
  } catch (err) {
    if (err instanceof VaultWriteError) {
      return { enabled: false, state: 'error', detail: settingDetail(err) };
    }
    return { enabled: false, state: 'error', detail: 'Write-back is off because the write folder could not be checked.' };
  }
}

export function writeVaultNote(input: VaultWriteInput): { path: string } {
  const env = envOf(input.env);
  if (typeof input.content !== 'string') throw new VaultWriteError('Note content is required.', 'bad_path', 400);
  if (!input.content.trim()) throw new VaultWriteError('Note content is required.', 'bad_path', 400);
  if (Buffer.byteLength(input.content, 'utf8') > VAULT_MAX_BYTES) {
    throw new VaultWriteError('The note is over the 1 MB cap.', 'too_large', 413);
  }
  const target = configuredTarget(env);
  if (!target.ok) throw new VaultWriteError(target.status.detail, 'disabled', 400);

  let sub: string[] = [];
  if (input.subdir?.trim()) {
    try {
      sub = parseRelativeDir(input.subdir);
    } catch (err) {
      if (err instanceof VaultWriteError) throw err;
      throw new VaultWriteError('That folder is not allowed.', 'bad_path', 400);
    }
  }
  const filename = noteFilename(input);
  const relDir = [...target.segments, ...sub].join('/');
  const rel = `${relDir}/${filename}`;
  assertRelAllowed(rel, target.extra);

  const dir = ensureDir(target.vaultReal, [...target.segments, ...sub]);
  const overwrite = input.overwrite === true;
  try {
    writeAtomic(dir, filename, input.content, overwrite);
  } catch (err) {
    if (err instanceof VaultWriteError && err.code === 'exists') {
      const suggestion = suggestName(dir, filename, relDir, target.extra);
      throw new VaultWriteError(err.message, 'exists', 409, { path: rel, ...suggestion });
    }
    throw err;
  }

  const full = path.resolve(dir, filename);
  let real: string;
  try {
    real = fs.realpathSync(full);
  } catch {
    throw new VaultWriteError('The note could not be written.', 'io', 500);
  }
  if (!isInside(target.vaultReal, real)) throw new VaultWriteError('That path escapes the vault.', 'bad_path', 400);
  const written = path.relative(target.vaultReal, real).split(path.sep).join('/');
  try {
    notifyHvosBrain({ hook: 'PostToolUse', label: `Saved note ${written}`, agent: 'founderos' }, env);
  } catch {
    // The city feed is optional. A failed post never undoes the save.
  }
  return { path: written };
}
