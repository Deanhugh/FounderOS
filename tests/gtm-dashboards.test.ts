import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { SAMPLE_BANNER } from '@/lib/gtm/schema';
import { SAMPLE_BUYER_SIGNAL, SAMPLE_ICP_GATE } from '@/lib/gtm/sample';
import { icpGateTotals, quoteSummary } from '@/lib/gtm/icp';
import { listGtmRuns } from '@/lib/gtm/vault';
import { loadBuyerSignalBoard, loadIcpGateBoard, loadViralMonitorBoard } from '@/lib/gtm/load';

function vault(): string {
  return mkdtempSync(path.join(tmpdir(), 'gtm-vault-'));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GTM vault reader', () => {
  test('no vault falls back to labelled sample data', () => {
    vi.stubEnv('OBSIDIAN_VAULT', '');
    const board = loadBuyerSignalBoard();
    expect(board.source).toBe('sample');
    expect(board.banner).toBe(SAMPLE_BANNER);
    expect(board.run.kind).toBe('buyer-signal');
    expect(loadViralMonitorBoard().source).toBe('sample');
    expect(loadIcpGateBoard().source).toBe('sample');
  });

  test('reads a valid run and ignores keys/, traversal, and junk files', () => {
    const dir = vault();
    mkdirSync(path.join(dir, 'gtm-runs', 'buyer-signal'), { recursive: true });
    mkdirSync(path.join(dir, 'keys'), { recursive: true });
    writeFileSync(path.join(dir, 'keys', 'secret.json'), JSON.stringify({ token: 'nope' }));
    writeFileSync(path.join(dir, 'gtm-runs', 'buyer-signal', 'notes.txt'), 'not json');
    writeFileSync(path.join(dir, 'gtm-runs', 'buyer-signal', 'bad.json'), '{');
    const run = { ...SAMPLE_BUYER_SIGNAL, id: 'live-1', label: 'Live enrichment', ranAt: '2026-12-19T01:00:00.000Z' };
    writeFileSync(path.join(dir, 'gtm-runs', 'buyer-signal', 'live-1.json'), JSON.stringify(run));
    vi.stubEnv('OBSIDIAN_VAULT', dir);

    const listed = listGtmRuns('buyer-signal');
    expect(listed.items.map((i) => i.id)).toEqual(['live-1']);
    const board = loadBuyerSignalBoard('live-1');
    expect(board.source).toBe('vault');
    expect(board.banner).toBeNull();
    expect(board.run.label).toBe('Live enrichment');
  });

  test('refuses a symlink run file', () => {
    const dir = vault();
    mkdirSync(path.join(dir, 'gtm-runs', 'icp-gate'), { recursive: true });
    const outside = path.join(vault(), 'outside.json');
    writeFileSync(outside, JSON.stringify(SAMPLE_ICP_GATE));
    symlinkSync(outside, path.join(dir, 'gtm-runs', 'icp-gate', 'linked.json'));
    vi.stubEnv('OBSIDIAN_VAULT', dir);
    expect(listGtmRuns('icp-gate').items).toEqual([]);
    expect(loadIcpGateBoard().source).toBe('sample');
  });
});

describe('ICP gate threshold', () => {
  test('raising the threshold drops more companies and increases savings', () => {
    const low = icpGateTotals(SAMPLE_ICP_GATE, 0.5);
    const high = icpGateTotals(SAMPLE_ICP_GATE, 0.9);
    expect(low.passed).toBeGreaterThan(high.passed);
    expect(high.dropped).toBeGreaterThan(low.dropped);
    expect(high.savedUsd).toBeGreaterThan(low.savedUsd);
    expect(quoteSummary(SAMPLE_ICP_GATE, 0.7)).toMatch(/No paid Treg run/);
  });
});

describe('GTM API routes', () => {
  test('GET answers 200 with sample payload on a blank vault', async () => {
    vi.stubEnv('OBSIDIAN_VAULT', '');
    const { GET } = await import('@/app/api/gtm/buyer-signal/route');
    const res = await GET(new Request('http://localhost/api/gtm/buyer-signal'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { source: string; banner: string };
    expect(body.source).toBe('sample');
    expect(body.banner).toBe(SAMPLE_BANNER);
  });
});
