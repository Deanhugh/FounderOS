import { afterEach, describe, expect, test, vi } from 'vitest';
import fs from 'node:fs';
import { mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { vaultWriteLayer } from '@/lib/brain-layers';
import { VAULT_MAX_BYTES } from '@/lib/connectors/obsidian';
import { VaultWriteError, parseRelativeDir, vaultWriteStatus, writeVaultNote } from '@/lib/connectors/obsidian-write';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function vault(): string {
  return mkdtempSync(path.join(tmpdir(), 'vault-write-'));
}

function arm(dir: string, writeDir = 'Second Brain', extra = '') {
  vi.stubEnv('OBSIDIAN_VAULT', dir);
  vi.stubEnv('OBSIDIAN_WRITE_DIR', writeDir);
  vi.stubEnv('OBSIDIAN_EXCLUDE', extra);
  vi.stubEnv('OBSIDIAN_INCLUDE_DOTDIRS', '.agents');
  vi.stubEnv('HVOS_BRAIN_URL', 'off');
  vi.stubEnv('HVOS_BRAIN_EVENTS', '');
}

function outsideOf(dir: string): string {
  return mkdtempSync(path.join(path.dirname(dir), 'outside-'));
}

describe('write-back is off when it is not configured', () => {
  test('unset write dir, or no vault, does not create a file', () => {
    const dir = vault();
    vi.stubEnv('OBSIDIAN_VAULT', dir);
    vi.stubEnv('OBSIDIAN_WRITE_DIR', '');
    const status = vaultWriteStatus();
    expect(status.enabled).toBe(false);
    expect(status.state).toBe('not_configured');
    expect(status.detail).toMatch(/OBSIDIAN_WRITE_DIR/);
    expect(status.detail).not.toMatch(/\/Users\/|\/home\/|\/tmp\//);
    expect(vaultWriteLayer(status)).toMatchObject({ name: 'Vault write-back', val: 'Off', state: 'off' });
    expect(() => writeVaultNote({ title: 'Hello', content: 'secret body' })).toThrow(VaultWriteError);
    expect(readdirSync(dir)).toEqual([]);

    vi.stubEnv('OBSIDIAN_VAULT', '');
    vi.stubEnv('OBSIDIAN_WRITE_DIR', 'Second Brain');
    expect(vaultWriteStatus().enabled).toBe(false);
    expect(() => writeVaultNote({ title: 'Hello', content: 'secret body' })).toThrow(/OBSIDIAN_VAULT/);
  });
});

describe('path containment', () => {
  test('absolute write dir, .., backslash, NUL, and encoded .. are refused and write nothing outside', () => {
    const dir = vault();
    const outside = outsideOf(dir);
    const attacks = [outside, `../${path.basename(outside)}`, '..', '../out', 'notes/../../out', 'notes\\..\\out', 'notes/%2e%2e/out', '.hidden', 'notes/.secret'];
    for (const writeDir of attacks) {
      arm(dir, writeDir);
      expect(vaultWriteStatus().enabled, writeDir).toBe(false);
      expect(() => writeVaultNote({ title: 'Hello', content: 'nope' }), writeDir).toThrow(VaultWriteError);
    }
    // A NUL cannot survive in a real environment variable. The check still
    // rejects it when the value is presented as a path string.
    expect(() => parseRelativeDir('notes/\0out')).toThrow(VaultWriteError);
    expect(() => writeVaultNote({
      title: 'Hello',
      content: 'nope',
      env: { ...process.env, OBSIDIAN_VAULT: dir, OBSIDIAN_WRITE_DIR: 'notes/\0out', OBSIDIAN_EXCLUDE: '' },
    })).toThrow(VaultWriteError);
    expect(readdirSync(outside)).toEqual([]);
    expect(readdirSync(dir)).toEqual([]);
  });

  test('subdir and filename traversal, absolute names, and non-.md names are refused', () => {
    const dir = vault();
    const outside = outsideOf(dir);
    arm(dir);
    const bad = [
      { subdir: `../${path.basename(outside)}` },
      { subdir: '..' },
      { subdir: '/tmp' },
      { subdir: '..\\..\\tmp' },
      { subdir: '%2e%2e/%2e%2e' },
      { subdir: 'ok/\0no' },
      { subdir: '.hidden' },
      { filename: '../Hello.md' },
      { filename: '/tmp/Hello.md' },
      { filename: '..%2fHello.md' },
      { filename: 'Hello.txt' },
      { filename: 'Hello' },
      { filename: '.secret.md' },
    ];
    for (const extra of bad) {
      expect(() => writeVaultNote({ title: 'Hello', content: 'nope', ...extra })).toThrow(VaultWriteError);
    }
    expect(readdirSync(outside)).toEqual([]);
    expect(readdirSync(dir)).toEqual([]);
  });

  test('deny-list paths and dot-folders are refused, including OBSIDIAN_EXCLUDE and an allow-listed dot dir', () => {
    const dir = vault();
    arm(dir, 'keys');
    expect(vaultWriteStatus().state).toBe('error');
    expect(() => writeVaultNote({ title: 'Hello', content: 'nope' })).toThrow(/deny-list|dot-folder|not allowed/i);

    arm(dir, 'mcp/systeme');
    expect(() => writeVaultNote({ title: 'Hello', content: 'nope' })).toThrow(VaultWriteError);

    arm(dir, 'Second Brain', 'Private');
    expect(() => writeVaultNote({ title: 'Hello', content: 'nope', subdir: 'Private' })).toThrow(/deny-list/i);
    expect(() => writeVaultNote({ filename: 'secrets.md', content: 'nope' })).toThrow(/deny-list/i);
    expect(() => writeVaultNote({ filename: '.env.md', content: 'nope' })).toThrow(VaultWriteError);
    expect(() => writeVaultNote({ filename: 'id_rsa.md', content: 'nope' })).toThrow(/deny-list/i);
    expect(() => writeVaultNote({ title: 'Hello', content: 'nope', subdir: '.agents' })).toThrow(VaultWriteError);
    expect(readdirSync(dir)).toEqual([]);
  });

  test('a symlinked write dir, ancestor, or target file is refused and the link is not followed', () => {
    const dir = vault();
    const outside = outsideOf(dir);
    writeFileSync(path.join(outside, 'kept.md'), 'original');

    symlinkSync(outside, path.join(dir, 'linked'));
    arm(dir, 'linked');
    expect(vaultWriteStatus().state).toBe('error');
    expect(() => writeVaultNote({ title: 'Hello', content: 'pwned' })).toThrow(/symbolic link/i);
    expect(readFileSync(path.join(outside, 'kept.md'), 'utf8')).toBe('original');

    fs.unlinkSync(path.join(dir, 'linked'));
    fs.mkdirSync(path.join(dir, 'notes'));
    symlinkSync(outside, path.join(dir, 'notes', 'sub'));
    arm(dir, 'notes');
    expect(() => writeVaultNote({ title: 'Hello', content: 'pwned', subdir: 'sub' })).toThrow(/symbolic link/i);
    expect(readdirSync(outside).sort()).toEqual(['kept.md']);

    const note = path.join(dir, 'notes', 'Hello.md');
    symlinkSync(path.join(outside, 'kept.md'), note);
    expect(() => writeVaultNote({ title: 'Hello', content: 'pwned', overwrite: true })).toThrow(/symbolic link/i);
    expect(readFileSync(path.join(outside, 'kept.md'), 'utf8')).toBe('original');
    expect(fs.lstatSync(note).isSymbolicLink()).toBe(true);
  });
});

describe('a note that is allowed', () => {
  test('writes only inside the write dir and returns the vault-relative path', () => {
    const dir = vault();
    arm(dir, 'Second Brain');
    const status = vaultWriteStatus();
    expect(status).toMatchObject({ enabled: true, state: 'connected', writeDir: 'Second Brain' });
    expect(status.detail).not.toContain(dir);
    expect(vaultWriteLayer(status).val).toBe('On');

    const written = writeVaultNote({ title: 'Hello there', content: 'note body', subdir: 'inbox' });
    expect(written.path).toBe('Second Brain/inbox/Hello there.md');
    expect(written.path.startsWith('/')).toBe(false);
    const full = path.join(dir, 'Second Brain', 'inbox', 'Hello there.md');
    expect(readFileSync(full, 'utf8')).toBe('note body');
    expect(fs.realpathSync(full).startsWith(fs.realpathSync(dir) + path.sep)).toBe(true);
    expect(fs.lstatSync(full).isSymbolicLink()).toBe(false);
    expect(readdirSync(path.join(dir, 'Second Brain', 'inbox')).some((name) => name.endsWith('.tmp'))).toBe(false);
  });

  test('refuses to overwrite unless overwrite is true, and offers a non-colliding name', () => {
    const dir = vault();
    arm(dir);
    writeVaultNote({ title: 'Hello', content: 'first' });
    writeFileSync(path.join(dir, 'Second Brain', 'Hello-2.md'), 'taken');
    try {
      writeVaultNote({ title: 'Hello', content: 'second' });
      throw new Error('expected a conflict');
    } catch (err) {
      expect(err).toBeInstanceOf(VaultWriteError);
      const conflict = err as VaultWriteError;
      expect(conflict.status).toBe(409);
      expect(conflict.path).toBe('Second Brain/Hello.md');
      expect(conflict.suggested).toBe('Second Brain/Hello-3.md');
      expect(conflict.suggestedFilename).toBe('Hello-3.md');
    }
    expect(readFileSync(path.join(dir, 'Second Brain', 'Hello.md'), 'utf8')).toBe('first');

    const replaced = writeVaultNote({ title: 'Hello', content: 'replaced', overwrite: true });
    expect(replaced.path).toBe('Second Brain/Hello.md');
    expect(readFileSync(path.join(dir, 'Second Brain', 'Hello.md'), 'utf8')).toBe('replaced');
  });

  test('publishes with an exclusive create and an atomic rename after fsync', () => {
    const dir = vault();
    arm(dir);
    const openSpy = vi.spyOn(fs, 'openSync');
    const fsyncSpy = vi.spyOn(fs, 'fsyncSync');
    const renameSpy = vi.spyOn(fs, 'renameSync');

    writeVaultNote({ title: 'Hello', content: 'full note' });

    const tmpOpen = openSpy.mock.calls.find((call) => String(call[0]).includes('.tmp'));
    expect(tmpOpen).toBeTruthy();
    expect((tmpOpen![1] as number) & fs.constants.O_EXCL).toBe(fs.constants.O_EXCL);
    expect((tmpOpen![1] as number) & fs.constants.O_NOFOLLOW).toBe(fs.constants.O_NOFOLLOW);

    const claim = openSpy.mock.calls.find((call) => String(call[0]).endsWith(`${path.sep}Hello.md`));
    expect(claim).toBeTruthy();
    expect((claim![1] as number) & fs.constants.O_EXCL).toBe(fs.constants.O_EXCL);

    const rename = renameSpy.mock.calls.find((call) => String(call[0]).includes('.tmp') && String(call[1]).endsWith(`${path.sep}Hello.md`));
    expect(rename).toBeTruthy();
    expect(fsyncSpy.mock.invocationCallOrder[0]).toBeLessThan(renameSpy.mock.invocationCallOrder[0]!);
    expect(readFileSync(path.join(dir, 'Second Brain', 'Hello.md'), 'utf8')).toBe('full note');
  });

  test('rejects a note over 1 MB and accepts one at exactly 1 MB', () => {
    const dir = vault();
    arm(dir);
    const exact = 'a'.repeat(VAULT_MAX_BYTES);
    expect(writeVaultNote({ title: 'Exact', content: exact }).path).toBe('Second Brain/Exact.md');
    expect(readFileSync(path.join(dir, 'Second Brain', 'Exact.md'), 'utf8')).toBe(exact);
    expect(() => writeVaultNote({ title: 'Over', content: `${exact}b` })).toThrow(/1 MB/);
    expect(fs.existsSync(path.join(dir, 'Second Brain', 'Over.md'))).toBe(false);
  });

  test('a saved note posts a short label only when HVOS_BRAIN_EVENTS=on, and a failed post still saves', async () => {
    const dir = vault();
    arm(dir);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    writeVaultNote({ title: 'Quiet', content: 'UNIQUE_BODY_QUIET' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubEnv('HVOS_BRAIN_URL', 'http://127.0.0.1:4640');
    vi.stubEnv('HVOS_BRAIN_EVENTS', 'on');
    const bodies: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      bodies.push(`${url} ${init?.body ?? ''}`);
      const headers = new Headers(init?.headers);
      expect(headers.get('origin')).toBeNull();
      expect(headers.get('host')).toBe('127.0.0.1:4640');
      return new Response(null, { status: 204 });
    }));
    const saved = writeVaultNote({ title: 'Loud', content: 'UNIQUE_BODY_LOUD' });
    expect(saved.path).toBe('Second Brain/Loud.md');
    await vi.waitFor(() => expect(bodies.length).toBe(1));
    expect(bodies[0]).toContain('/api/event');
    expect(bodies[0]).not.toContain('/api/run');
    expect(bodies[0]).not.toContain('UNIQUE_BODY_LOUD');
    expect(bodies[0]).toContain('Saved note Second Brain/Loud.md');
    expect(JSON.parse(bodies[0].slice(bodies[0].indexOf('{')))).not.toHaveProperty('cwd');

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('brain down');
    }));
    expect(writeVaultNote({ title: 'Still', content: 'kept' }).path).toBe('Second Brain/Still.md');
  });
});

describe('POST /api/brain/notes', () => {
  test('localhost same-origin writes, a foreign host or origin is refused, and a collision is 409', async () => {
    const dir = vault();
    arm(dir);
    const { GET, POST } = await import('@/app/api/brain/notes/route');
    const status = await GET(new Request('http://localhost/api/brain/notes'));
    expect(status.status).toBe(200);
    const statusBody = await status.json();
    expect(statusBody.enabled).toBe(true);
    expect(statusBody.writeDir).toBe('Second Brain');
    expect(JSON.stringify(statusBody)).not.toContain(dir);

    const ok = await POST(new Request('http://127.0.0.1:4100/api/brain/notes', {
      method: 'POST',
      headers: { host: '127.0.0.1:4100', origin: 'http://127.0.0.1:4100', 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'From API', content: 'api body' }),
    }));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, path: 'Second Brain/From API.md' });

    const again = await POST(new Request('http://127.0.0.1:4100/api/brain/notes', {
      method: 'POST',
      headers: { host: '127.0.0.1:4100', origin: 'http://127.0.0.1:4100', 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'From API', content: 'other' }),
    }));
    expect(again.status).toBe(409);
    const conflict = await again.json();
    expect(conflict.suggestedFilename).toBe('From API-2.md');
    expect(readFileSync(path.join(dir, 'Second Brain', 'From API.md'), 'utf8')).toBe('api body');

    const foreignHost = await POST(new Request('http://localhost/api/brain/notes', {
      method: 'POST',
      headers: { host: 'evil.example', 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Nope', content: 'x' }),
    }));
    expect(foreignHost.status).toBe(403);

    const foreignOrigin = await POST(new Request('http://127.0.0.1:4100/api/brain/notes', {
      method: 'POST',
      headers: { host: '127.0.0.1:4100', origin: 'http://evil.example', 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Nope', content: 'x' }),
    }));
    expect(foreignOrigin.status).toBe(403);
    expect(fs.existsSync(path.join(dir, 'Second Brain', 'Nope.md'))).toBe(false);

    const huge = await POST(new Request('http://localhost/api/brain/notes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Huge', content: 'b'.repeat(VAULT_MAX_BYTES + 1) }),
    }));
    expect(huge.status).toBe(413);
  });
});
