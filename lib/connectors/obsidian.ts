import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ConnectorStatus } from '@/lib/connectors/types';

/**
 * Local Obsidian vault. OBSIDIAN_VAULT is an absolute folder (a leading ~ is
 * expanded). Unset, relative, or missing paths stay not_configured — nothing
 * here pretends a default folder is connected.
 *
 * Dot-directories are skipped unless named in OBSIDIAN_INCLUDE_DOTDIRS.
 * `.git`, `.obsidian`, `.trash`, `node_modules` and the other entries of
 * ALWAYS_SKIP_DIRS are skipped even when listed. The deny-list below is the
 * default exclusion from the vault build script: OBSIDIAN_EXCLUDE can add
 * paths or patterns, and it cannot remove these defaults. The same check
 * applies inside an allow-listed dot-folder. Symbolic links and files over
 * 1 MB are never read.
 */

const WALK_CAP = 5000;
const NOTE_CONTENT_CAP = 20_000;
/** Files strictly larger than this are skipped (1 MiB). */
export const VAULT_MAX_BYTES = 1_048_576;

/** Never entered, even if OBSIDIAN_INCLUDE_DOTDIRS names them. */
export const ALWAYS_SKIP_DIRS = new Set([
  '.git',
  '.obsidian',
  '.trash',
  'node_modules',
  '.svn',
  '.hg',
  '.bzr',
]);

const DENY_DIRS = new Set(['.git', '.obsidian', 'node_modules', 'keys', 'drive-audit', 'gmail-cleanup']);
const DENY_FILE =
  /(^|\/)(\.env[^/]*|run\.sh|token\.json|secrets\.[^/]*|[^/]*\.(pem|key|p12|pfx|token)|[^/]*credentials[^/]*\.json|id_rsa[^/]*|id_ed25519[^/]*)$/i;

const UNSET_DETAIL =
  'OBSIDIAN_VAULT is not set. Set it to the absolute path of your Obsidian vault, for example /path/to/your/vault.';
const RELATIVE_DETAIL =
  'OBSIDIAN_VAULT must be an absolute path, for example /path/to/your/vault. A relative path is not used.';

export type VaultResolution =
  | { ok: true; path: string }
  | { ok: false; reason: 'unset' | 'relative' | 'missing' | 'not_directory' | 'unreadable'; detail: string; path?: string };

export type VaultReadOptions = {
  /** Folder names, including the leading dot. Defaults to OBSIDIAN_INCLUDE_DOTDIRS. */
  includeDotDirs?: readonly string[];
  /** Extra deny paths/patterns, comma-separated. Defaults to OBSIDIAN_EXCLUDE. */
  extraExclude?: string;
};

type ExtraExclude = { segments: Set<string>; prefixes: string[]; globs: RegExp[] };

function displayPath(p: string): string {
  const home = os.homedir();
  if (p === home) return '~';
  if (p.startsWith(home + path.sep)) return `~${p.slice(home.length)}`;
  return p;
}

/** Built-in denial. Matches the reference predicate exactly (posix relative path). */
export function isBuiltinVaultDenied(rel: string): boolean {
  return rel.split('/').some((p) => DENY_DIRS.has(p)) || rel.startsWith('mcp/systeme/') || DENY_FILE.test(rel);
}

function parseExtraExclude(raw: string | undefined): ExtraExclude {
  const segments = new Set<string>();
  const prefixes: string[] = [];
  const globs: RegExp[] = [];
  for (const part of (raw ?? '').split(',')) {
    const token = part.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!token) continue;
    if (token.includes('*') || token.includes('?')) {
      const body = token
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*/g, '::DS::')
        .replace(/\*/g, '[^/]*')
        .replace(/\?/g, '[^/]')
        .replace(/::DS::/g, '.*');
      globs.push(new RegExp(`^${body}$`, 'i'));
      continue;
    }
    if (token.includes('/')) prefixes.push(token);
    else segments.add(token);
  }
  return { segments, prefixes, globs };
}

function extraDenied(rel: string, extra: ExtraExclude): boolean {
  if (rel.split('/').some((p) => extra.segments.has(p))) return true;
  if (extra.prefixes.some((p) => rel === p || rel.startsWith(`${p}/`))) return true;
  return extra.globs.some((re) => re.test(rel));
}

/**
 * True when a vault-relative posix path must not be read. Built-in denials
 * always win; `extraRaw` (OBSIDIAN_EXCLUDE) only adds to them.
 */
export function isVaultRelDenied(rel: string, extraRaw?: string): boolean {
  const norm = rel.split('\\').join('/').replace(/^\/+/, '');
  if (isBuiltinVaultDenied(norm)) return true;
  return extraDenied(norm, parseExtraExclude(extraRaw));
}

export function resolveVaultPath(raw: string | undefined, home = os.homedir()): VaultResolution {
  const trimmed = raw?.trim();
  if (!trimmed) return { ok: false, reason: 'unset', detail: UNSET_DETAIL };
  let candidate = trimmed;
  if (candidate === '~') candidate = home;
  else if (candidate.startsWith('~/')) candidate = path.join(home, candidate.slice(2));
  if (!path.isAbsolute(candidate)) return { ok: false, reason: 'relative', detail: RELATIVE_DETAIL };
  let st: fs.Stats;
  try {
    // Follow one symlink at the root so a linked vault folder still works.
    // Links inside the vault are skipped by the walk.
    st = fs.statSync(candidate);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      return {
        ok: false,
        reason: 'missing',
        path: candidate,
        detail: `No vault folder at ${displayPath(candidate)}. Set OBSIDIAN_VAULT to the absolute path of your vault, for example /path/to/your/vault.`,
      };
    }
    return {
      ok: false,
      reason: 'unreadable',
      path: candidate,
      detail: `Vault at ${displayPath(candidate)} could not be read${code ? ` (${code})` : ''}.`,
    };
  }
  if (!st.isDirectory()) {
    return {
      ok: false,
      reason: 'not_directory',
      path: candidate,
      detail: `OBSIDIAN_VAULT is not a folder (${displayPath(candidate)}).`,
    };
  }
  return { ok: true, path: candidate };
}

function listFromEnv(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function resolvedOptions(opts?: VaultReadOptions, env: NodeJS.ProcessEnv = process.env): { include: Set<string>; extra: string } {
  return {
    include: new Set(opts?.includeDotDirs ?? listFromEnv(env.OBSIDIAN_INCLUDE_DOTDIRS)),
    extra: opts?.extraExclude ?? env.OBSIDIAN_EXCLUDE ?? '',
  };
}

function skipDir(name: string, rel: string, opts: { include: Set<string>; extra: string }): boolean {
  if (ALWAYS_SKIP_DIRS.has(name)) return true;
  if (name.startsWith('.') && !opts.include.has(name)) return true;
  if (isVaultRelDenied(rel, opts.extra)) return true;
  // `mcp/systeme` itself does not match the `mcp/systeme/` prefix; the
  // trailing slash does, so the directory is not entered.
  if (isVaultRelDenied(`${rel}/`, opts.extra)) return true;
  return false;
}

function walkVault(root: string, opts: { include: Set<string>; extra: string }, onFile: (rel: string, full: string) => void): void {
  const state = { visited: 0 };
  const visit = (dir: string) => {
    if (state.visited > WALK_CAP) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      state.visited += 1;
      if (state.visited > WALK_CAP) return;
      const full = path.join(dir, entry.name);
      let st: fs.Stats;
      try {
        st = fs.lstatSync(full);
      } catch {
        continue;
      }
      if (st.isSymbolicLink()) continue;
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (st.isDirectory()) {
        if (skipDir(entry.name, rel, opts)) continue;
        visit(full);
        continue;
      }
      if (!st.isFile() || entry.name.startsWith('.') || !entry.name.endsWith('.md')) continue;
      if (isVaultRelDenied(rel, opts.extra)) continue;
      if (st.size > VAULT_MAX_BYTES) continue;
      onFile(rel, full);
    }
  };
  visit(root);
}

export function countVaultNotes(root: string, opts?: VaultReadOptions): number {
  let notes = 0;
  walkVault(root, resolvedOptions(opts), () => {
    notes += 1;
  });
  return notes;
}

/**
 * Markdown notes as `{ path, content }` rows for the /brain constellation.
 * Pass `vaultPath` to read a specific folder (tests). With no argument the
 * path comes from OBSIDIAN_VAULT; unset or missing yields `[]` and never throws.
 */
export function readVaultNotes(vaultPath?: string, opts?: VaultReadOptions): { path: string; content: string }[] {
  let root: string | null;
  if (vaultPath) root = vaultPath;
  else {
    const found = resolveVaultPath(process.env.OBSIDIAN_VAULT);
    root = found.ok ? found.path : null;
  }
  if (!root) return [];
  const notes: { path: string; content: string }[] = [];
  walkVault(root, resolvedOptions(opts), (rel, full) => {
    try {
      notes.push({
        path: rel,
        content: fs.readFileSync(full, 'utf8').slice(0, NOTE_CONTENT_CAP),
      });
    } catch {
      // unreadable file — skip it
    }
  });
  return notes.sort((a, b) => a.path.localeCompare(b.path));
}

export async function obsidianStatus(): Promise<ConnectorStatus> {
  const base = { id: 'obsidian', name: 'Notes Vault', kind: 'knowledge' as const };
  const found = resolveVaultPath(process.env.OBSIDIAN_VAULT);
  if (!found.ok) {
    return { ...base, state: found.reason === 'unreadable' ? 'error' : 'not_configured', detail: found.detail };
  }
  try {
    fs.readdirSync(found.path);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    const where = displayPath(found.path);
    const detail =
      code === 'EPERM' || code === 'EACCES'
        ? `Vault exists at ${where} but this process cannot read it. On macOS, grant Files and Folders access. Otherwise check the directory permissions.`
        : `Vault at ${where} could not be read${code ? ` (${code})` : ''}.`;
    return { ...base, state: 'error', detail };
  }
  const notes = countVaultNotes(found.path);
  return {
    ...base,
    state: 'connected',
    detail: `${notes.toLocaleString('en-US')} markdown notes at ${displayPath(found.path)}`,
    meta: { notes },
  };
}
