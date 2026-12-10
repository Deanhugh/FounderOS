import { afterEach, describe, expect, test, vi } from 'vitest';
import fs from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isSqliteDiskIoError, openDb } from '@/lib/db';

/**
 * `next build` used to open the on-disk database while generating pages.
 * Parallel workers then deleted demo-data/ out from under each other and
 * SQLite raised "disk I/O error". The build phase must not create that file.
 */

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('SQLite during next build', () => {
  test('getDb uses memory and does not create a database file', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'glados-build-'));
    vi.spyOn(process, 'cwd').mockReturnValue(root);
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    vi.stubEnv('GLADOS_DEFAULT_MODE', 'demo');
    vi.stubEnv('GLADOS_MODE_FILE', path.join(root, '.glados-mode'));
    vi.stubEnv('GLADOS_DB', '');
    vi.stubEnv('FOUNDER_OS_DB', '');
    vi.resetModules();
    const { getDb } = await import('@/lib/data');
    const db = getDb();
    expect(db.departments.all().length).toBeGreaterThan(0);
    expect(fs.existsSync(path.join(root, 'demo-data', 'glados.db'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'data', 'glados.db'))).toBe(false);
    db.close();
  });

  test('ensureDemoStore does not build demo-data during the production build', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'glados-build-'));
    vi.spyOn(process, 'cwd').mockReturnValue(root);
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    vi.stubEnv('GLADOS_DEFAULT_MODE', 'demo');
    vi.stubEnv('GLADOS_MODE_FILE', path.join(root, '.glados-mode'));
    vi.stubEnv('GLADOS_DATA_DIR', '');
    vi.resetModules();
    const { invalidateModeCache } = await import('@/lib/paths');
    invalidateModeCache();
    const { ensureDemoStore } = await import('@/lib/demo/store');
    ensureDemoStore();
    expect(fs.existsSync(path.join(root, 'demo-data'))).toBe(false);
  });

  test('a normal file still uses WAL, and disk I/O errors are recognised', () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'glados-wal-')), 't.db');
    const db = openDb(file);
    expect(db.journalMode()).toBe('wal');
    db.close();
    const io = Object.assign(new Error('disk I/O error'), { code: 'SQLITE_IOERR' });
    expect(isSqliteDiskIoError(io)).toBe(true);
    expect(isSqliteDiskIoError(new Error('disk I/O error'))).toBe(true);
    expect(isSqliteDiskIoError(new Error('no such table'))).toBe(false);
  });
});
