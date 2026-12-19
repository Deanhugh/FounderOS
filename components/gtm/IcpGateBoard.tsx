'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ICP_THRESHOLD_MAX, ICP_THRESHOLD_MIN, companyPasses, icpGateTotals, quoteSummary } from '@/lib/gtm/icp';
import type { GtmBoardPayload, IcpCompany, IcpGateRun } from '@/lib/gtm/schema';
import { Badge, Pill, RunSelect, SampleBanner, SpendHoldNote, money } from '@/components/gtm/bits';

export function IcpGateBoard({ initial }: { initial: GtmBoardPayload<IcpGateRun> }) {
  const router = useRouter();
  const run = initial.run;
  const [threshold, setThreshold] = useState(run.defaultThreshold);
  const [source, setSource] = useState<'all' | IcpCompany['source']>('all');
  const [selectedId, setSelectedId] = useState(run.companies[0]?.id ?? null);
  const [copied, setCopied] = useState(false);

  const totals = useMemo(() => icpGateTotals(run, threshold), [run, threshold]);
  const rows = useMemo(
    () => run.companies.filter((c) => (source === 'all' ? true : c.source === source)).sort((a, b) => b.icpScore - a.icpScore),
    [run.companies, source],
  );
  const selected = run.companies.find((c) => c.id === selectedId) ?? rows[0] ?? null;

  async function copyQuote() {
    const text = quoteSummary(run, threshold);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div>
      {initial.banner && <SampleBanner text={initial.banner} />}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12.5px] text-os-muted">Score raw company lists with Jev before paying for person or email enrichment.</p>
        <RunSelect runs={initial.runs} value={run.id} onChange={(id) => router.push(`/icp-gate?run=${encodeURIComponent(id)}`)} />
      </div>
      <SpendHoldNote>
        Live Treg enrichment is paused. This board only reads gtm-runs/icp-gate/*.json or the labelled sample. Copy the quote before any paid run.
      </SpendHoldNote>

      <div className="grid gap-3 xl:grid-cols-[260px_minmax(0,1.2fr)_minmax(260px,0.9fr)]">
        <section className="rounded-lg-t border border-os-border bg-os-surface p-3">
          <h2 className="text-[15px] font-medium text-os-text">{totals.total} raw companies judged</h2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-lg-t border border-os-border bg-os-bg px-3 py-2">
              <div className="text-[10px] uppercase tracking-[0.08em] text-os-dim">Passed</div>
              <div className="font-mono text-[22px] text-os-ok">{totals.passed}</div>
            </div>
            <div className="rounded-lg-t border border-os-border bg-os-bg px-3 py-2">
              <div className="text-[10px] uppercase tracking-[0.08em] text-os-dim">Dropped before enrichment</div>
              <div className="font-mono text-[22px] text-os-text">{totals.dropped}</div>
            </div>
          </div>
          <div className="mt-3 rounded-lg-t border border-os-border bg-os-bg px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.08em] text-os-dim">Jev gate spend</div>
            <div className="font-mono text-[18px] text-os-accent">{money(run.spend.jevUsd, 4)}</div>
          </div>
          <div className="mt-2 rounded-lg-t border border-os-border bg-os-bg px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.08em] text-os-dim">Enrichment spend saved</div>
            <div className="font-mono text-[18px] text-os-text">{money(totals.savedUsd, 2)}</div>
            <div className="text-[11px] text-os-dim">{money(run.enrichmentUsdPerCompany, 2)} estimated per company</div>
          </div>
          <label className="mt-4 block text-[12px] text-os-muted">
            ICP fit threshold {threshold.toFixed(2)}
            <input
              type="range"
              min={ICP_THRESHOLD_MIN}
              max={ICP_THRESHOLD_MAX}
              step={0.01}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="mt-2 w-full"
            />
          </label>
        </section>

        <section className="rounded-lg-t border border-os-border bg-os-surface p-3">
          <div className="mb-2 flex flex-wrap gap-1">
            {(['all', 'Google Maps', 'B2B List', 'LinkedIn'] as const).map((s) => (
              <Pill key={s} active={source === s} onClick={() => setSource(s)}>
                {s}
              </Pill>
            ))}
          </div>
          <div className="overflow-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="text-[10px] uppercase tracking-[0.06em] text-os-dim">
                <tr>
                  <th className="py-1 pr-2">Company</th>
                  <th className="py-1 pr-2">Vertical</th>
                  <th className="py-1 pr-2">Country</th>
                  <th className="py-1 pr-2">ICP</th>
                  <th className="py-1">Gate</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const pass = companyPasses(c, threshold);
                  return (
                    <tr
                      key={c.id}
                      className={`cursor-pointer border-t border-os-hairline ${selected?.id === c.id ? 'bg-os-accent/10' : 'hover:bg-os-surface2'}`}
                      onClick={() => setSelectedId(c.id)}
                    >
                      <td className="py-1.5 pr-2">
                        <div className="text-os-text">{c.name}</div>
                        <div className="text-[11px] text-os-dim">
                          {c.source} · {c.domain}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {c.tags.map((t) => (
                            <Badge key={t}>{t}</Badge>
                          ))}
                        </div>
                      </td>
                      <td className="py-1.5 pr-2 text-os-muted">{c.vertical}</td>
                      <td className="py-1.5 pr-2 text-os-muted">{c.country}</td>
                      <td className="py-1.5 pr-2 font-mono text-os-text">{c.icpScore.toFixed(2)}</td>
                      <td className="py-1.5">
                        <Badge tone={pass ? 'ok' : 'muted'}>{pass ? 'Pass' : 'Drop'}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-lg-t border border-os-border bg-os-surface p-3">
          <h2 className="text-[15px] font-medium text-os-text">Company inspector</h2>
          {selected ? (
            <div className="mt-2">
              <div className="text-[14px] text-os-text">{selected.name}</div>
              <div className="text-[12px] text-os-muted">
                {selected.domain} · {selected.source}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                <Badge tone="accent">ICP {selected.icpScore.toFixed(2)}</Badge>
                <Badge>{selected.vertical}</Badge>
                <Badge>{selected.country}</Badge>
                {selected.staff != null && <Badge>{selected.staff} staff</Badge>}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {selected.tags.map((t) => (
                  <Badge key={t}>{t}</Badge>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {selected.country === 'US' && selected.compliance.usNoContact && <Badge tone="warn">US: Collect & track only / No-contact</Badge>}
                {selected.country === 'Canada' && selected.compliance.caslReview && <Badge tone="warn">CA: CASL review</Badge>}
                {selected.compliance.dncChecked && <Badge tone="ok">DNC checked</Badge>}
              </div>
            </div>
          ) : (
            <p className="mt-2 text-[12px] text-os-dim">Select a company.</p>
          )}

          <h3 className="mb-2 mt-4 text-[13px] font-medium text-os-text">Approved for Enrichment Queue</h3>
          <ul className="max-h-[280px] space-y-1 overflow-auto">
            {totals.queue.map((c) => (
              <li key={c.id} className="rounded-md-t border border-os-hairline px-2 py-1.5">
                <div className="text-[12.5px] text-os-text">{c.name}</div>
                <div className="text-[11px] text-os-dim">
                  {c.country} · ICP {c.icpScore.toFixed(2)}
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {c.country === 'US' && c.compliance.usNoContact && <Badge tone="warn">US: Collect & track only / No-contact</Badge>}
                  {c.country === 'Canada' && c.compliance.caslReview && <Badge tone="warn">CA: CASL review</Badge>}
                  {c.compliance.dncChecked && <Badge tone="ok">DNC checked</Badge>}
                </div>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => void copyQuote()}
            className="mt-3 w-full rounded-md-t border border-os-border bg-os-surface2 px-3 py-2 text-[12.5px] text-os-text hover:border-os-border-strong"
          >
            {copied ? 'Quote copied' : 'Copy Quote Summary'}
          </button>
          <p className="mt-2 text-[11px] text-os-dim">
            Estimated Treg cost if the queue is approved: {money(totals.passed * run.enrichmentUsdPerCompany, 2)}. This button copies the quote only.
          </p>
        </section>
      </div>
    </div>
  );
}
