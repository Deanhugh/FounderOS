import { SAMPLE_BANNER, type BuyerSignalRun, type GtmBoardPayload, type GtmKind, type IcpGateRun, type ViralMonitorRun } from '@/lib/gtm/schema';
import { SAMPLE_BUYER_SIGNAL, SAMPLE_ICP_GATE, SAMPLE_VIRAL_MONITOR } from '@/lib/gtm/sample';
import { gtmVaultStatus, listGtmRuns, readGtmRun } from '@/lib/gtm/vault';

const SAMPLES = {
  'buyer-signal': SAMPLE_BUYER_SIGNAL,
  'viral-monitor': SAMPLE_VIRAL_MONITOR,
  'icp-gate': SAMPLE_ICP_GATE,
} as const;

function samplePayload<T extends BuyerSignalRun | ViralMonitorRun | IcpGateRun>(kind: T['kind'], run: T): GtmBoardPayload<T> {
  const vault = gtmVaultStatus();
  return {
    ok: true,
    kind,
    source: 'sample',
    banner: SAMPLE_BANNER,
    spendHold: true,
    vault,
    runs: [{ id: run.id, label: run.label, ranAt: run.ranAt, path: 'sample' }],
    run,
  };
}

export function loadBuyerSignalBoard(runId?: string | null): GtmBoardPayload<BuyerSignalRun> {
  const listed = listGtmRuns('buyer-signal');
  const run = readGtmRun('buyer-signal', runId) as BuyerSignalRun | null;
  if (!run) return samplePayload('buyer-signal', SAMPLE_BUYER_SIGNAL);
  return {
    ok: true,
    kind: 'buyer-signal',
    source: 'vault',
    banner: null,
    spendHold: true,
    vault: gtmVaultStatus(),
    runs: listed.items,
    run,
  };
}

export function loadViralMonitorBoard(runId?: string | null): GtmBoardPayload<ViralMonitorRun> {
  const listed = listGtmRuns('viral-monitor');
  const run = readGtmRun('viral-monitor', runId) as ViralMonitorRun | null;
  if (!run) return samplePayload('viral-monitor', SAMPLE_VIRAL_MONITOR);
  return {
    ok: true,
    kind: 'viral-monitor',
    source: 'vault',
    banner: null,
    spendHold: true,
    vault: gtmVaultStatus(),
    runs: listed.items,
    run,
  };
}

export function loadIcpGateBoard(runId?: string | null): GtmBoardPayload<IcpGateRun> {
  const listed = listGtmRuns('icp-gate');
  const run = readGtmRun('icp-gate', runId) as IcpGateRun | null;
  if (!run) return samplePayload('icp-gate', SAMPLE_ICP_GATE);
  return {
    ok: true,
    kind: 'icp-gate',
    source: 'vault',
    banner: null,
    spendHold: true,
    vault: gtmVaultStatus(),
    runs: listed.items,
    run,
  };
}

export function loadGtmBoard(kind: GtmKind, runId?: string | null) {
  if (kind === 'buyer-signal') return loadBuyerSignalBoard(runId);
  if (kind === 'viral-monitor') return loadViralMonitorBoard(runId);
  return loadIcpGateBoard(runId);
}

export { SAMPLES };
