import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { SAMPLE_BANNER, LocalBusinessRunSchema } from '@/lib/gtm/schema';
import { SAMPLE_LOCAL_BUSINESS } from '@/lib/gtm/local-business-sample';
import {
  EMPTY_FILTERS,
  FULLY_RESEARCHED_USD,
  estimateLocalBusinessCost,
  filterBusinesses,
  filterSummary,
  leadsToCsv,
  matchesFilters,
} from '@/lib/gtm/local-business';
import { loadLocalBusinessBoard } from '@/lib/gtm/load';
import { listGtmRuns } from '@/lib/gtm/vault';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Local Business sample', () => {
  test('sample run parses and has 12–15 GTA listings', () => {
    const parsed = LocalBusinessRunSchema.safeParse(SAMPLE_LOCAL_BUSINESS);
    expect(parsed.success).toBe(true);
    expect(SAMPLE_LOCAL_BUSINESS.businesses.length).toBeGreaterThanOrEqual(12);
    expect(SAMPLE_LOCAL_BUSINESS.businesses.length).toBeLessThanOrEqual(15);
    expect(SAMPLE_LOCAL_BUSINESS.query.location).toMatch(/Toronto/);
  });
});

describe('Local Business filters and cost', () => {
  const all = SAMPLE_LOCAL_BUSINESS.businesses;

  test('no-website and rating filters shrink the list', () => {
    const none = filterBusinesses(all, EMPTY_FILTERS);
    const noSite = filterBusinesses(all, { ...EMPTY_FILTERS, noWebsite: true });
    const rated = filterBusinesses(all, { ...EMPTY_FILTERS, rated45: true, reviews20: true });
    expect(none).toHaveLength(all.length);
    expect(noSite.length).toBeGreaterThan(0);
    expect(noSite.every((b) => !b.website)).toBe(true);
    expect(rated.every((b) => b.rating >= 4.5 && b.reviewCount >= 20)).toBe(true);
    expect(rated.length).toBeLessThan(all.length);
  });

  test('email, ads, closed, and text search combine', () => {
    const emailAds = filterBusinesses(all, { ...EMPTY_FILTERS, hasEmail: true, hasLiveAds: true, notClosed: true });
    expect(emailAds.every((b) => b.email && b.liveAds > 0 && !b.closed)).toBe(true);
    const closed = all.find((b) => b.closed)!;
    expect(matchesFilters(closed, { ...EMPTY_FILTERS, notClosed: true })).toBe(false);
    const search = filterBusinesses(all, { ...EMPTY_FILTERS, search: 'Leslieville' });
    expect(search.some((b) => b.neighborhood === 'Leslieville')).toBe(true);
    expect(filterSummary(emailAds).withAds).toBe(emailAds.length);
  });

  test('cost estimator uses catalog rates and filtered lead count', () => {
    const filtered = filterBusinesses(all, { ...EMPTY_FILTERS, noWebsite: true });
    const cost = estimateLocalBusinessCost(filtered);
    expect(cost.filteredCount).toBe(filtered.length);
    expect(cost.researchUsd).toBeCloseTo(filtered.length * FULLY_RESEARCHED_USD, 5);
    expect(cost.totalUsd).toBeGreaterThan(cost.researchUsd);
    expect(estimateLocalBusinessCost([]).totalUsd).toBeCloseTo(0.00023, 5);
  });

  test('CSV export includes a header and one row per lead', () => {
    const csv = leadsToCsv(all.slice(0, 2));
    const lines = csv.split('\n');
    expect(lines[0]).toMatch(/^#,Business,/);
    expect(lines).toHaveLength(3);
    expect(csv).toMatch(/Harbourline Plumbing/);
  });
});

describe('Local Business vault loader', () => {
  test('blank vault falls back to labelled sample data', () => {
    vi.stubEnv('OBSIDIAN_VAULT', '');
    const board = loadLocalBusinessBoard();
    expect(board.source).toBe('sample');
    expect(board.banner).toBe(SAMPLE_BANNER);
    expect(board.run.kind).toBe('local-business');
  });

  test('reads a valid vault run', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'gtm-local-'));
    mkdirSync(path.join(dir, 'gtm-runs', 'local-business'), { recursive: true });
    const run = { ...SAMPLE_LOCAL_BUSINESS, id: 'live-gta', label: 'Live GTA run', ranAt: '2026-12-19T02:00:00.000Z' };
    writeFileSync(path.join(dir, 'gtm-runs', 'local-business', 'live-gta.json'), JSON.stringify(run));
    vi.stubEnv('OBSIDIAN_VAULT', dir);
    expect(listGtmRuns('local-business').items.map((i) => i.id)).toEqual(['live-gta']);
    const board = loadLocalBusinessBoard('live-gta');
    expect(board.source).toBe('vault');
    expect(board.banner).toBeNull();
    expect(board.run.label).toBe('Live GTA run');
  });
});

describe('Local Business API', () => {
  test('GET answers 200 with sample payload on a blank vault', async () => {
    vi.stubEnv('OBSIDIAN_VAULT', '');
    const { GET } = await import('@/app/api/gtm/local-business/route');
    const res = await GET(new Request('http://localhost/api/gtm/local-business'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { source: string; banner: string; run: { businesses: unknown[] } };
    expect(body.source).toBe('sample');
    expect(body.banner).toBe(SAMPLE_BANNER);
    expect(body.run.businesses.length).toBeGreaterThanOrEqual(12);
  });
});
