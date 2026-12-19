import type { IcpCompany, IcpGateRun } from '@/lib/gtm/schema';

export const ICP_THRESHOLD_MIN = 0.5;
export const ICP_THRESHOLD_MAX = 0.95;
export const ICP_THRESHOLD_DEFAULT = 0.7;

export function clampThreshold(raw: number): number {
  if (!Number.isFinite(raw)) return ICP_THRESHOLD_DEFAULT;
  return Math.min(ICP_THRESHOLD_MAX, Math.max(ICP_THRESHOLD_MIN, Math.round(raw * 100) / 100));
}

export function companyPasses(company: IcpCompany, threshold: number): boolean {
  return company.icpScore >= threshold;
}

export function icpGateTotals(run: IcpGateRun, threshold: number) {
  const t = clampThreshold(threshold);
  const passed = run.companies.filter((c) => companyPasses(c, t));
  const dropped = run.companies.filter((c) => !companyPasses(c, t));
  return {
    threshold: t,
    total: run.companies.length,
    passed: passed.length,
    dropped: dropped.length,
    savedUsd: dropped.length * run.enrichmentUsdPerCompany,
    queue: passed,
  };
}

export function quoteSummary(run: IcpGateRun, threshold: number): string {
  const totals = icpGateTotals(run, threshold);
  const lines = [
    `ICP Gate quote — ${run.label}`,
    `Threshold: ${totals.threshold.toFixed(2)}`,
    `Passed: ${totals.passed} of ${totals.total}`,
    `Dropped before enrichment: ${totals.dropped}`,
    `Jev gate spend: $${run.spend.jevUsd.toFixed(4)}`,
    `Estimated enrichment if approved: $${(totals.passed * run.enrichmentUsdPerCompany).toFixed(2)}`,
    `Estimated enrichment saved: $${totals.savedUsd.toFixed(2)}`,
    '',
    'Approved for enrichment queue:',
    ...totals.queue.map((c) => `- ${c.name} (${c.domain}) · ${c.vertical} · ${c.country} · ICP ${c.icpScore.toFixed(2)}`),
    '',
    'No paid Treg run is started from this board. Review this quote before approving spend.',
  ];
  return lines.join('\n');
}
