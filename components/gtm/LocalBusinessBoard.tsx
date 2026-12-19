'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { GtmBoardPayload, LocalBusinessRun } from '@/lib/gtm/schema';
import {
  EMPTY_FILTERS,
  FULLY_RESEARCHED_USD,
  LOCAL_BUSINESS_RATES,
  estimateLocalBusinessCost,
  filterBusinesses,
  filterCaption,
  leadsToCsv,
  sortBusinesses,
  type LocalBusinessFilters,
  type SortKey,
} from '@/lib/gtm/local-business';
import { Badge, Pill, RunSelect, SampleBanner, SpendHoldNote, money } from '@/components/gtm/bits';
import { LocalBusinessMap } from '@/components/gtm/LocalBusinessMap';
import { LocalBusinessMindMap } from '@/components/gtm/LocalBusinessMindMap';
import { LocalBusinessReport } from '@/components/gtm/LocalBusinessReport';

const VIEWS = [
  { id: 'map', label: 'Map & Discovery' },
  { id: 'hub', label: 'Multi-Source Hub' },
  { id: 'table', label: 'Lead Table & Deep Reports' },
] as const;

type ViewId = (typeof VIEWS)[number]['id'];

export function LocalBusinessBoard({ initial }: { initial: GtmBoardPayload<LocalBusinessRun> }) {
  const router = useRouter();
  const run = initial.run;
  const [view, setView] = useState<ViewId>('map');
  const [filters, setFilters] = useState<LocalBusinessFilters>(EMPTY_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(run.businesses[0]?.id ?? null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [costOpen, setCostOpen] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('rating');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const filtered = useMemo(() => filterBusinesses(run.businesses, filters), [run.businesses, filters]);
  const sorted = useMemo(() => sortBusinesses(filtered, sortKey, sortDir), [filtered, sortKey, sortDir]);
  const selected = filtered.find((b) => b.id === selectedId) ?? filtered[0] ?? null;
  const report = filtered.find((b) => b.id === reportId) ?? null;
  const cost = estimateLocalBusinessCost(filtered);

  function toggle<K extends keyof LocalBusinessFilters>(key: K) {
    setFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function exportCsv() {
    const blob = new Blob([leadsToCsv(sorted)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${run.id}-leads.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function clickSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  }

  return (
    <div>
      {initial.banner && <SampleBanner text={initial.banner} />}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-os-border bg-os-surface px-3 py-1 text-[12.5px] text-os-text">
            Find {run.query.category} in {run.query.location}
          </span>
          <Badge tone={initial.source === 'vault' ? 'ok' : 'warn'}>{initial.source === 'vault' ? 'Vault' : 'Sample'}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {initial.runs.length >= 2 ? (
            <RunSelect runs={initial.runs} value={run.id} onChange={(id) => router.push(`/local-business?run=${encodeURIComponent(id)}`)} />
          ) : (
            <label className="flex items-center gap-2 text-[12px] text-os-muted">
              Run
              <select
                className="rounded-md-t border border-os-border bg-os-surface px-2 py-1 text-[12.5px] text-os-text outline-none"
                value={run.id}
                onChange={(e) => router.push(`/local-business?run=${encodeURIComponent(e.target.value)}`)}
              >
                {initial.runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label} · {r.ranAt.slice(0, 10)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            onClick={() => setCostOpen((o) => !o)}
            className="rounded-md-t border border-os-border bg-os-surface2 px-2 py-1 text-[12px] text-os-muted hover:text-os-text"
          >
            Cost & Live Run Info
          </button>
        </div>
      </div>
      <SpendHoldNote>
        Live Treg research is paused. This board reads gtm-runs/local-business/*.json. Paid runs happen only after a quoted Treg workflow is approved. Until a vault file exists, the labelled sample below is shown.
      </SpendHoldNote>

      {costOpen && (
        <section className="mb-3 rounded-lg-t border border-os-border bg-os-surface p-3">
          <h2 className="text-[14px] font-medium text-os-text">Cost & Live Run Info</h2>
          <p className="mt-1 text-[12px] text-os-muted">
            Catalog rates only. This panel does not start a paid call. Filtered leads: {cost.filteredCount}. Estimated research {money(cost.researchUsd, 2)} at ~
            {money(FULLY_RESEARCHED_USD, 2)} per business. Discovery estimate {money(cost.discoveryUsd, 4)}. Total {money(cost.totalUsd, 2)}.
          </p>
          <ul className="mt-2 grid gap-1 md:grid-cols-2">
            {LOCAL_BUSINESS_RATES.map((r) => (
              <li key={r.id} className="rounded-md-t border border-os-hairline px-2 py-1.5 text-[12px] text-os-muted">
                <span className="text-os-text">{r.label}</span>
                <span className="block font-mono text-[11px] text-os-dim">
                  {r.id} · {money(r.usd, 5)}/{r.unit}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-os-dim">One business, fully researched: ≈ {money(FULLY_RESEARCHED_USD, 2)}</p>
        </section>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Pill active={filters.noWebsite} onClick={() => toggle('noWebsite')}>
          No website
        </Pill>
        <label className="flex items-center gap-1 text-[12px] text-os-muted">
          <input type="checkbox" checked={filters.rated45} onChange={() => toggle('rated45')} />
          Rated 4.5+
        </label>
        <label className="flex items-center gap-1 text-[12px] text-os-muted">
          <input type="checkbox" checked={filters.reviews20} onChange={() => toggle('reviews20')} />
          20+ reviews
        </label>
        <label className="flex items-center gap-1 text-[12px] text-os-muted">
          <input type="checkbox" checked={filters.hasEmail} onChange={() => toggle('hasEmail')} />
          Has an email
        </label>
        <label className="flex items-center gap-1 text-[12px] text-os-muted">
          <input type="checkbox" checked={filters.hasLiveAds} onChange={() => toggle('hasLiveAds')} />
          Has live ads
        </label>
        <label className="flex items-center gap-1 text-[12px] text-os-muted">
          <input type="checkbox" checked={filters.notClosed} onChange={() => toggle('notClosed')} />
          Not closed
        </label>
        <input
          type="search"
          value={filters.search}
          onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
          placeholder="Search leads"
          className="rounded-md-t border border-os-border bg-os-surface px-2 py-1 text-[12.5px] text-os-text outline-none"
        />
        <button type="button" onClick={exportCsv} className="rounded-md-t border border-os-border bg-os-surface2 px-2 py-1 text-[12px] text-os-muted hover:text-os-text">
          Export CSV
        </button>
        <span className="text-[12px] text-os-dim">{filtered.length} shown</span>
      </div>

      <div className="mb-3 flex flex-wrap gap-1">
        {VIEWS.map((v) => (
          <Pill key={v.id} active={view === v.id} onClick={() => setView(v.id)}>
            {v.label}
          </Pill>
        ))}
      </div>

      {view === 'map' && <LocalBusinessMap businesses={filtered} selectedId={selected?.id ?? null} onSelect={setSelectedId} />}
      {view === 'hub' && <LocalBusinessMindMap business={selected} />}
      {view === 'table' && (
        <section className="rounded-lg-t border border-os-border bg-os-surface p-3">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-medium text-os-text">Each business lead, fully researched</h2>
              <p className="text-[12px] text-os-muted">
                ≈ {money(FULLY_RESEARCHED_USD, 2)} · {filterCaption(filters, run.query)} · {filtered.length} leads
              </p>
            </div>
          </div>
          <div className="overflow-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="text-[10px] uppercase tracking-[0.06em] text-os-dim">
                <tr>
                  <th className="py-1 pr-2">#</th>
                  <th className="py-1 pr-2">
                    <button type="button" onClick={() => clickSort('name')}>
                      Business
                    </button>
                  </th>
                  <th className="py-1 pr-2">
                    <button type="button" onClick={() => clickSort('rating')}>
                      Rating
                    </button>
                  </th>
                  <th className="py-1 pr-2">Phone</th>
                  <th className="py-1 pr-2">Email</th>
                  <th className="py-1 pr-2">Instagram</th>
                  <th className="py-1 pr-2">
                    <button type="button" onClick={() => clickSort('liveAds')}>
                      Live Ads
                    </button>
                  </th>
                  <th className="py-1 pr-2">
                    <button type="button" onClick={() => clickSort('replyRate')}>
                      Reply Rate
                    </button>
                  </th>
                  <th className="py-1 pr-2">
                    <button type="button" onClick={() => clickSort('mapsRank')}>
                      Maps Rank
                    </button>
                  </th>
                  <th className="py-1">Report</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((b, i) => (
                  <tr key={b.id} className={`border-t border-os-hairline ${selected?.id === b.id ? 'bg-os-accent/10' : ''}`}>
                    <td className="py-1.5 pr-2 font-mono text-os-dim">{i + 1}</td>
                    <td className="py-1.5 pr-2">
                      <button type="button" className="text-left text-os-text" onClick={() => setSelectedId(b.id)}>
                        {b.name}
                      </button>
                      <div className="text-[11px] text-os-dim">
                        {b.category} · {b.neighborhood}
                      </div>
                    </td>
                    <td className="py-1.5 pr-2 font-mono text-os-text">
                      {b.rating.toFixed(1)} ({b.reviewCount})
                    </td>
                    <td className="py-1.5 pr-2 text-os-muted">{b.phone ?? '—'}</td>
                    <td className="py-1.5 pr-2 text-os-muted">{b.email ?? '—'}</td>
                    <td className="py-1.5 pr-2 text-os-muted">{b.instagram?.handle ?? '—'}</td>
                    <td className="py-1.5 pr-2 font-mono text-os-text">{b.liveAds || '—'}</td>
                    <td className="py-1.5 pr-2 font-mono text-os-text">{Math.round(b.replyRate * 100)}%</td>
                    <td className="py-1.5 pr-2 font-mono text-os-text">{b.mapsRank ?? '—'}</td>
                    <td className="py-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(b.id);
                          setReportId(b.id);
                        }}
                        className="rounded-md-t border border-os-border px-2 py-0.5 text-[11px] text-os-accent"
                      >
                        Ready
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report && (
            <div className="mt-3">
              <LocalBusinessReport business={report} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
