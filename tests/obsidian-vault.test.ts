import { afterEach, describe, expect, test, vi } from 'vitest';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { notesVaultLayer } from '@/lib/brain-layers';
import {
  ALWAYS_SKIP_DIRS,
  VAULT_MAX_BYTES,
  countVaultNotes,
  isBuiltinVaultDenied,
  isVaultRelDenied,
  obsidianStatus,
  readVaultNotes,
  resolveVaultPath,
} from '@/lib/connectors/obsidian';

/**
 * Reference exclusion from the vault build script. The connector's built-in
 * check has to match this exactly; OBSIDIAN_EXCLUDE may only add to it.
 */
const DENY_DIRS = new Set(['.git', '.obsidian', 'node_modules', 'keys', 'drive-audit', 'gmail-cleanup']);
const DENY_FILE =
  /(^|\/)(\.env[^/]*|run\.sh|token\.json|secrets\.[^/]*|[^/]*\.(pem|key|p12|pfx|token)|[^/]*credentials[^/]*\.json|id_rsa[^/]*|id_ed25519[^/]*)$/i;
const referenceDenied = (rel: string) =>
  rel.split('/').some((p) => DENY_DIRS.has(p)) || rel.startsWith('mcp/systeme/') || DENY_FILE.test(rel);

const REFERENCE_PATHS = [
  'notes/hello.md',
  '.env',
  '.env.local',
  'nested/.env.production',
  'run.sh',
  'bin/run.sh',
  'token.json',
  'secrets.md',
  'secrets.json',
  'certs/server.pem',
  'certs/server.KEY',
  'certs/id.p12',
  'certs/id.pfx',
  'api.token',
  'app.credentials.json',
  'prod-credentials-backup.json',
  'id_rsa',
  'id_rsa.pub',
  'ssh/id_ed25519',
  'keys/note.md',
  'drive-audit/a.md',
  'gmail-cleanup/a.md',
  '.git/config',
  '.obsidian/app.json',
  'node_modules/pkg/index.md',
  'mcp/systeme/secret.md',
  'mcp/systeme/nested/a.md',
  'mcp/other.md',
  'mcp/systeme',
];

afterEach(() => {
  vi.unstubAllEnvs();
});

function vault(): string {
  return mkdtempSync(path.join(tmpdir(), 'obsidian-vault-'));
}

describe('vault path', () => {
  test('unset OBSIDIAN_VAULT is not configured and does not invent a folder', async () => {
    vi.stubEnv('OBSIDIAN_VAULT', '');
    const found = resolveVaultPath(process.env.OBSIDIAN_VAULT);
    expect(found.ok).toBe(false);
    if (!found.ok) expect(found.reason).toBe('unset');
    const status = await obsidianStatus();
    expect(status.state).toBe('not_configured');
    expect(status.id).toBe('obsidian');
    expect(status.detail).toMatch(/OBSIDIAN_VAULT/);
    expect(status.detail).toMatch(/\/path\/to\/your\/vault/);
    expect(status.detail).not.toMatch(/\/Users\/|\/home\//);
    expect(readVaultNotes()).toEqual([]);
    expect(notesVaultLayer(status)).toMatchObject({ name: 'Notes vault', val: 'Not configured', state: 'off' });
  });

  test('a relative path is refused', async () => {
    vi.stubEnv('OBSIDIAN_VAULT', 'notes');
    const found = resolveVaultPath('notes');
    expect(found.ok).toBe(false);
    if (!found.ok) expect(found.reason).toBe('relative');
    const status = await obsidianStatus();
    expect(status.state).toBe('not_configured');
    expect(status.detail).toMatch(/absolute/);
  });

  test('a missing absolute path is not configured and names that path', async () => {
    const missing = path.join(tmpdir(), 'founderos-no-such-vault');
    vi.stubEnv('OBSIDIAN_VAULT', missing);
    const status = await obsidianStatus();
    expect(status.state).toBe('not_configured');
    expect(status.detail).toContain(missing);
    expect(readVaultNotes()).toEqual([]);
  });

  test('a path that is not a folder is not configured', async () => {
    const dir = vault();
    const file = path.join(dir, 'not-a-vault');
    writeFileSync(file, 'nope');
    vi.stubEnv('OBSIDIAN_VAULT', file);
    const status = await obsidianStatus();
    expect(status.state).toBe('not_configured');
    expect(status.detail).toMatch(/not a folder/);
  });

  test('an absolute folder is connected and readVaultNotes uses it', async () => {
    const dir = vault();
    writeFileSync(path.join(dir, 'Welcome.md'), '# Welcome\nhello vault');
    vi.stubEnv('OBSIDIAN_VAULT', dir);
    const found = resolveVaultPath(dir);
    expect(found).toEqual({ ok: true, path: dir });
    const status = await obsidianStatus();
    expect(status.state).toBe('connected');
    expect(status.meta).toEqual({ notes: 1 });
    expect(status.detail).toContain('1 markdown note');
    expect(readVaultNotes().map((n) => n.path)).toEqual(['Welcome.md']);
    expect(notesVaultLayer(status).val).toBe('Live');
  });

  test('a leading ~ expands against the home passed in', () => {
    const dir = vault();
    const home = path.dirname(dir);
    const found = resolveVaultPath(`~/${path.basename(dir)}`, home);
    expect(found).toEqual({ ok: true, path: dir });
  });
});

describe('dot-folder allow-list', () => {
  test('dot-folders stay hidden unless named, and hard skips stay hidden even when named', () => {
    const dir = vault();
    writeFileSync(path.join(dir, 'Welcome.md'), 'hi');
    mkdirSync(path.join(dir, '.agents', 'nested'), { recursive: true });
    writeFileSync(path.join(dir, '.agents', 'agent.md'), 'agent note');
    writeFileSync(path.join(dir, '.agents', 'nested', 'more.md'), 'more');
    for (const name of ['.git', '.obsidian', '.trash', 'node_modules', '.svn']) {
      mkdirSync(path.join(dir, name), { recursive: true });
      writeFileSync(path.join(dir, name, 'hidden.md'), 'nope');
    }
    const blocked = ['.git', '.obsidian', '.trash', 'node_modules', '.svn', '.agents'];
    const without = readVaultNotes(dir, { includeDotDirs: [] }).map((n) => n.path);
    expect(without).toEqual(['Welcome.md']);
    const withAllow = readVaultNotes(dir, { includeDotDirs: blocked }).map((n) => n.path);
    expect(withAllow).toEqual(['.agents/agent.md', '.agents/nested/more.md', 'Welcome.md']);
    for (const name of ALWAYS_SKIP_DIRS) expect(withAllow.join('\n')).not.toContain(`${name}/`);
  });

  test('OBSIDIAN_INCLUDE_DOTDIRS is read when options are omitted', () => {
    const dir = vault();
    mkdirSync(path.join(dir, '.agents'));
    writeFileSync(path.join(dir, '.agents', 'agent.md'), 'agent note');
    writeFileSync(path.join(dir, 'Welcome.md'), 'hi');
    vi.stubEnv('OBSIDIAN_INCLUDE_DOTDIRS', '.agents, .git');
    expect(readVaultNotes(dir).map((n) => n.path)).toEqual(['.agents/agent.md', 'Welcome.md']);
  });
});

describe('secrets deny-list', () => {
  test('the built-in predicate matches the reference exclusion exactly', () => {
    for (const rel of REFERENCE_PATHS) {
      expect(isBuiltinVaultDenied(rel), rel).toBe(referenceDenied(rel));
    }
    expect(referenceDenied('.env.local')).toBe(true);
    expect(referenceDenied('keys/note.md')).toBe(true);
    expect(referenceDenied('mcp/systeme/secret.md')).toBe(true);
    expect(referenceDenied('app.credentials.json')).toBe(true);
    expect(referenceDenied('certs/server.pem')).toBe(true);
    expect(referenceDenied('notes/hello.md')).toBe(false);
    expect(referenceDenied('mcp/other.md')).toBe(false);
  });

  test('denied files are not read, including inside an allow-listed dot-folder, and extra excludes cannot lift the defaults', () => {
    const dir = vault();
    writeFileSync(path.join(dir, 'Welcome.md'), 'keep');
    writeFileSync(path.join(dir, 'secrets.md'), 'SHOULD NOT APPEAR');
    writeFileSync(path.join(dir, 'id_rsa.md'), 'SHOULD NOT APPEAR');
    writeFileSync(path.join(dir, 'app.credentials.json'), '{"token":"nope"}');
    writeFileSync(path.join(dir, 'server.pem'), '-----BEGIN');
    writeFileSync(path.join(dir, '.env'), 'SECRET=1');
    writeFileSync(path.join(dir, '.env.local'), 'SECRET=2');
    mkdirSync(path.join(dir, 'keys'));
    writeFileSync(path.join(dir, 'keys', 'note.md'), 'SHOULD NOT APPEAR');
    mkdirSync(path.join(dir, 'mcp', 'systeme'), { recursive: true });
    writeFileSync(path.join(dir, 'mcp', 'systeme', 'secret.md'), 'SHOULD NOT APPEAR');
    writeFileSync(path.join(dir, 'mcp', 'other.md'), 'mcp other');
    mkdirSync(path.join(dir, '.agents'));
    writeFileSync(path.join(dir, '.agents', 'ok.md'), 'allowed agent');
    writeFileSync(path.join(dir, '.agents', 'secrets.md'), 'SHOULD NOT APPEAR');
    writeFileSync(path.join(dir, '.agents', 'token.json'), '{"access_token":"nope"}');
    mkdirSync(path.join(dir, 'Private'), { recursive: true });
    writeFileSync(path.join(dir, 'Private', 'nope.md'), 'SHOULD NOT APPEAR');
    mkdirSync(path.join(dir, 'drafts'), { recursive: true });
    writeFileSync(path.join(dir, 'drafts', 'skip.md'), 'SHOULD NOT APPEAR');
    writeFileSync(path.join(dir, 'drafts', 'keep.md'), 'draft keep');

    const notes = readVaultNotes(dir, {
      includeDotDirs: ['.agents', '.git', 'keys'],
      extraExclude: 'Private,drafts/skip.md',
    });
    const paths = notes.map((n) => n.path);
    expect(paths).toEqual([...paths].sort((a, b) => a.localeCompare(b)));
    expect(paths).toEqual(expect.arrayContaining(['.agents/ok.md', 'Welcome.md', 'drafts/keep.md', 'mcp/other.md']));
    expect(paths).toHaveLength(4);
    const blob = notes.map((n) => n.content).join('\n');
    expect(blob).not.toContain('SHOULD NOT APPEAR');
    expect(blob).not.toContain('BEGIN');
    expect(blob).not.toContain('access_token');
    expect(isVaultRelDenied('.env', 'Public')).toBe(true);
    expect(isVaultRelDenied('keys/note.md', '')).toBe(true);
    expect(isVaultRelDenied('notes/hello.md', 'notes')).toBe(true);
  });
});

describe('symlinks and size', () => {
  test('symbolic links are skipped, including a linked directory', () => {
    const dir = vault();
    writeFileSync(path.join(dir, 'Welcome.md'), 'hi');
    symlinkSync(path.join(dir, 'Welcome.md'), path.join(dir, 'link.md'));
    mkdirSync(path.join(dir, 'real'));
    writeFileSync(path.join(dir, 'real', 'inside.md'), 'inside');
    symlinkSync(path.join(dir, 'real'), path.join(dir, 'linked'));
    const paths = readVaultNotes(dir).map((n) => n.path);
    expect(paths).toEqual([...paths].sort((a, b) => a.localeCompare(b)));
    expect(paths).toEqual(['Welcome.md', 'real/inside.md'].sort((a, b) => a.localeCompare(b)));
    expect(paths.some((p) => p === 'link.md' || p.startsWith('linked/'))).toBe(false);
  });

  test('files over 1 MB are skipped; a file at exactly 1 MB is read and capped', () => {
    const dir = vault();
    writeFileSync(path.join(dir, 'exact.md'), Buffer.alloc(VAULT_MAX_BYTES, 0x61));
    writeFileSync(path.join(dir, 'over.md'), Buffer.alloc(VAULT_MAX_BYTES + 1, 0x62));
    const notes = readVaultNotes(dir);
    expect(notes.map((n) => n.path)).toEqual(['exact.md']);
    expect(notes[0].content.length).toBeLessThanOrEqual(20_000);
    expect(countVaultNotes(dir)).toBe(1);
  });
});
