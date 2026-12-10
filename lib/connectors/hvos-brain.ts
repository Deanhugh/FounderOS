/**
 * Server-side client for the local 3D Brain (HowardVernon2.0OS apps/3d-brain).
 *
 * The browser cannot call it: the Brain returns 403 unless Host is
 * `localhost:<port>` or `127.0.0.1:<port>`, and 403 when Origin's host differs.
 * FounderOS calls it with no Origin header. Node's fetch sets Host from the
 * URL, so the URL itself is the loopback host:port, and we also set Host to
 * that same value.
 *
 * Allowed paths only. POST /api/run, /api/dictate, /api/tts, /api/reveal and
 * /api/node are never called. There are no retries.
 */

export const HVOS_DEFAULT_URL = 'http://127.0.0.1:4640';

export const HVOS_TIMEOUTS = {
  status: 2_000,
  graph: 3_000,
  events: 2_000,
  ask: 130_000,
  event: 800,
} as const;

export const HVOS_ALLOWED_PATHS = ['/api/jarvis', '/api/graph', '/api/events', '/api/ask', '/api/event'] as const;

export const HVOS_FORBIDDEN_PATHS = ['/api/run', '/api/dictate', '/api/tts', '/api/reveal', '/api/node'] as const;

const ALLOWED = new Set<string>(HVOS_ALLOWED_PATHS);
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1']);

export class HvosError extends Error {
  readonly code: 'off' | 'invalid' | 'forbidden' | 'timeout' | 'unreachable' | 'http' | 'bad_response';
  constructor(message: string, code: HvosError['code']) {
    super(message);
    this.name = 'HvosError';
    this.code = code;
  }
}

export type HvosTarget = { ok: true; base: string; hostHeader: string } | { ok: false; reason: 'off' | 'invalid'; detail: string };

export function resolveHvosBrainUrl(raw: string | undefined): HvosTarget {
  const trimmed = raw?.trim() ?? '';
  if (trimmed.toLowerCase() === 'off') {
    return { ok: false, reason: 'off', detail: '3D Brain is off (HVOS_BRAIN_URL=off).' };
  }
  const value = trimmed || HVOS_DEFAULT_URL;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: 'invalid', detail: 'HVOS_BRAIN_URL is not a valid URL. Use http://127.0.0.1:4640 or set it to off.' };
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const pathOk = url.pathname === '/' || url.pathname === '';
  if (
    url.protocol !== 'http:' ||
    !LOOPBACK.has(host) ||
    !url.port ||
    url.username ||
    url.password ||
    !pathOk ||
    url.search ||
    url.hash
  ) {
    return {
      ok: false,
      reason: 'invalid',
      detail: 'HVOS_BRAIN_URL must be an http URL on 127.0.0.1, localhost, or ::1 with an explicit port and no path. Anything else is not configured.',
    };
  }
  const hostHeader = host === '::1' ? `[::1]:${url.port}` : `${host}:${url.port}`;
  const baseHost = host === '::1' ? '[::1]' : host;
  return { ok: true, base: `http://${baseHost}:${url.port}`, hostHeader };
}

export function hvosPathAllowed(pathname: string): boolean {
  return ALLOWED.has(pathname.split('?')[0] ?? '');
}

export function hvosEventsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.HVOS_BRAIN_EVENTS ?? '').trim().toLowerCase() === 'on';
}

export async function hvosCall(
  pathname: string,
  opts: { method?: string; body?: string; timeoutMs: number; accept?: string; env?: NodeJS.ProcessEnv },
): Promise<Response> {
  const pathOnly = pathname.split('?')[0] ?? pathname;
  if (!hvosPathAllowed(pathOnly)) {
    throw new HvosError(`Refusing to call ${pathOnly}.`, 'forbidden');
  }
  const env = opts.env ?? process.env;
  const target = resolveHvosBrainUrl(env.HVOS_BRAIN_URL);
  if (!target.ok) throw new HvosError(target.detail, target.reason === 'off' ? 'off' : 'invalid');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs);
  try {
    const headers = new Headers();
    headers.set('accept', opts.accept ?? 'application/json');
    headers.set('host', target.hostHeader);
    if (opts.body) headers.set('content-type', 'application/json');
    return await fetch(`${target.base}${pathname}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body,
      signal: ctrl.signal,
      redirect: 'error',
      cache: 'no-store',
    });
  } catch (err) {
    if (ctrl.signal.aborted) {
      throw new HvosError(`3D Brain did not answer within ${Math.round(opts.timeoutMs / 1000)}s.`, 'timeout');
    }
    const message = err instanceof Error ? err.message : 'request failed';
    throw new HvosError(`Could not reach 3D Brain at ${target.hostHeader} (${message}).`, 'unreachable');
  } finally {
    clearTimeout(timer);
  }
}

export type JarvisView = {
  codex: boolean | null;
  codexDetail: string | null;
  tts: string | null;
  ttsBaseUrl: string | null;
  ttsVoice: string | null;
  ttsModel: string | null;
  ttsRejectedRemote: boolean | null;
  voiceInput: boolean | null;
  stt: string | null;
  edits: boolean | number | null;
};

export type HvosStatus = {
  configured: boolean;
  state: 'connected' | 'not_connected' | 'not_configured';
  detail: string;
  host: string | null;
  jarvis?: JarvisView;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function clip(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.trim() ? value.slice(0, max) : null;
}

function bool(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function pickJarvis(body: unknown): JarvisView | null {
  const o = asRecord(body);
  if (!o) return null;
  const edits = bool(o.edits) ?? num(o.edits);
  return {
    codex: bool(o.codex),
    codexDetail: clip(o.codexDetail, 240),
    tts: clip(o.tts, 80),
    ttsBaseUrl: clip(o.ttsBaseUrl, 120),
    ttsVoice: clip(o.ttsVoice, 80),
    ttsModel: clip(o.ttsModel, 80),
    ttsRejectedRemote: bool(o.ttsRejectedRemote),
    voiceInput: bool(o.voiceInput),
    stt: clip(o.stt, 80),
    edits,
  };
}

export type GraphSummary = {
  name: string | null;
  generatedAt: string | null;
  totals: { nodes: number; links: number; words: number } | null;
  bySource: { source: string; count: number | null }[];
  hubs: { label: string }[];
  warnings: string[];
};

export function summarizeGraph(body: unknown): { ok: true; summary: GraphSummary } | { ok: false; error: string } {
  const root = asRecord(body);
  if (!root) return { ok: false, error: '3D Brain graph was not a JSON object.' };
  const brain = asRecord(root.brain);
  const inventory = asRecord(root.inventory);
  const totalsRaw = asRecord(inventory?.totals);
  const nodes = num(totalsRaw?.nodes);
  const links = num(totalsRaw?.links);
  const words = num(totalsRaw?.words);
  const totals = nodes !== null && links !== null && words !== null ? { nodes, links, words } : null;
  const warnings = Array.isArray(root.warnings)
    ? root.warnings.filter((w): w is string => typeof w === 'string').slice(0, 5).map((w) => w.slice(0, 180))
    : [];
  return {
    ok: true,
    summary: {
      name: clip(brain?.name, 80),
      generatedAt: clip(root.generatedAt, 40),
      totals,
      bySource: sourcesOf(inventory?.bySource),
      hubs: hubsOf(inventory?.hubs),
      warnings,
    },
  };
}

function sourcesOf(raw: unknown): { source: string; count: number | null }[] {
  if (Array.isArray(raw)) {
    const out: { source: string; count: number | null }[] = [];
    for (const item of raw) {
      const o = asRecord(item);
      if (!o) continue;
      const source = clip(o.source, 80) ?? clip(o.name, 80);
      if (!source) continue;
      out.push({ source, count: num(o.nodes) ?? num(o.count) ?? num(o.notes) });
      if (out.length >= 12) break;
    }
    return out;
  }
  const o = asRecord(raw);
  if (!o) return [];
  return Object.entries(o)
    .slice(0, 12)
    .map(([source, value]) => {
      const rec = asRecord(value);
      return { source: source.slice(0, 80), count: num(value) ?? (rec ? num(rec.nodes) ?? num(rec.count) : null) };
    });
}

function hubsOf(raw: unknown): { label: string }[] {
  if (!Array.isArray(raw)) return [];
  const out: { label: string }[] = [];
  for (const item of raw) {
    const label =
      typeof item === 'string'
        ? item.slice(0, 180)
        : (clip(asRecord(item)?.label, 180) ?? clip(asRecord(item)?.name, 180) ?? clip(asRecord(item)?.title, 180) ?? clip(asRecord(item)?.path, 180) ?? clip(asRecord(item)?.id, 180));
    if (!label) continue;
    out.push({ label });
    if (out.length >= 8) break;
  }
  return out;
}

export type HvosEventRow = { id: string; hook: string; label: string; ts: string | null; ok: boolean | null };

export function parseSseHello(buffer: string): { catchup: unknown[] } | null {
  const blocks = buffer.replace(/\r\n/g, '\n').split('\n\n');
  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed || trimmed.startsWith(':')) continue;
    const data = block
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).replace(/^ /, ''))
      .join('\n');
    if (!data) continue;
    try {
      const json = JSON.parse(data) as { type?: unknown; catchup?: unknown };
      if (json.type === 'hello' && Array.isArray(json.catchup)) return { catchup: json.catchup };
    } catch {
      // A partial frame is completed by the next chunk.
    }
  }
  return null;
}

export function summarizeEvents(catchup: unknown): HvosEventRow[] {
  if (!Array.isArray(catchup)) return [];
  const out: HvosEventRow[] = [];
  for (let i = 0; i < catchup.length && out.length < 20; i++) {
    const o = asRecord(catchup[i]);
    if (!o) continue;
    const label = clip(o.label, 180) ?? clip(o.text, 180) ?? '';
    const hook = clip(o.hook, 80) ?? '';
    if (!label && !hook) continue;
    out.push({
      id: clip(o.id, 80) ?? String(i),
      hook,
      label,
      ts: clip(o.ts, 40),
      ok: bool(o.ok),
    });
  }
  return out;
}

export async function hvosJarvisStatus(env: NodeJS.ProcessEnv = process.env): Promise<HvosStatus> {
  const target = resolveHvosBrainUrl(env.HVOS_BRAIN_URL);
  if (!target.ok) return { configured: false, state: 'not_configured', detail: target.detail, host: null };
  try {
    const res = await hvosCall('/api/jarvis', { timeoutMs: HVOS_TIMEOUTS.status, env });
    if (!res.ok) {
      return {
        configured: true,
        state: 'not_connected',
        detail: `Not connected. 3D Brain refused the status check (${res.status}).`,
        host: target.hostHeader,
      };
    }
    const json: unknown = await res.json().catch(() => null);
    const jarvis = pickJarvis(json);
    if (!jarvis) {
      return { configured: true, state: 'not_connected', detail: 'Not connected. 3D Brain status was not JSON.', host: target.hostHeader };
    }
    return {
      configured: true,
      state: 'connected',
      detail: `Connected. 3D Brain answered on ${target.hostHeader}.`,
      host: target.hostHeader,
      jarvis,
    };
  } catch (err) {
    const detail = err instanceof HvosError ? `Not connected. ${err.message}` : 'Not connected. 3D Brain status check failed.';
    return { configured: true, state: 'not_connected', detail, host: target.hostHeader };
  }
}

async function readEvents(env: NodeJS.ProcessEnv): Promise<HvosEventRow[]> {
  const res = await hvosCall('/api/events', { timeoutMs: HVOS_TIMEOUTS.events, accept: 'text/event-stream', env });
  if (!res.ok) throw new HvosError(`3D Brain events returned ${res.status}.`, 'http');
  if (!res.body) throw new HvosError('3D Brain events stream was empty.', 'bad_response');
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    while (Date.now() - started < HVOS_TIMEOUTS.events) {
      const remaining = HVOS_TIMEOUTS.events - (Date.now() - started);
      const chunk = await new Promise<ReadableStreamReadResult<Uint8Array>>((resolve, reject) => {
        timer = setTimeout(() => reject(new HvosError('3D Brain events stream did not send a hello.', 'timeout')), remaining);
        reader.read().then(
          (value) => {
            if (timer) clearTimeout(timer);
            resolve(value);
          },
          (err) => {
            if (timer) clearTimeout(timer);
            reject(err);
          },
        );
      });
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });
      const hello = parseSseHello(buf);
      if (hello) return summarizeEvents(hello.catchup);
    }
  } finally {
    if (timer) clearTimeout(timer);
    await reader.cancel().catch(() => {});
  }
  throw new HvosError('3D Brain events stream did not send a hello.', 'timeout');
}

export type HvosPanel = HvosStatus & {
  graph: GraphSummary | null;
  graphError: string | null;
  events: HvosEventRow[] | null;
  eventsError: string | null;
};

export async function hvosPanel(env: NodeJS.ProcessEnv = process.env): Promise<HvosPanel> {
  const status = await hvosJarvisStatus(env);
  if (status.state !== 'connected') return { ...status, graph: null, graphError: null, events: null, eventsError: null };
  let graph: GraphSummary | null = null;
  let graphError: string | null = null;
  try {
    const res = await hvosCall('/api/graph', { timeoutMs: HVOS_TIMEOUTS.graph, env });
    if (!res.ok) graphError = `3D Brain graph returned ${res.status}.`;
    else {
      const parsed = summarizeGraph(await res.json().catch(() => null));
      if (!parsed.ok) graphError = parsed.error;
      else graph = parsed.summary;
    }
  } catch (err) {
    graphError = err instanceof Error ? err.message : 'Graph request failed.';
  }
  let events: HvosEventRow[] | null = null;
  let eventsError: string | null = null;
  try {
    events = await readEvents(env);
  } catch (err) {
    eventsError = err instanceof Error ? err.message : 'Events request failed.';
  }
  return { ...status, graph, graphError, events, eventsError };
}

export type HvosAskResult = { say: string; needsRun: boolean; engine: 'codex' | 'local' | 'none' | null };

function slimHistory(history: unknown): { role: string; text: string }[] {
  if (!Array.isArray(history)) return [];
  const out: { role: string; text: string }[] = [];
  for (const item of history) {
    const o = asRecord(item);
    if (!o) continue;
    const text = typeof o.text === 'string' ? o.text : typeof o.content === 'string' ? o.content : '';
    if (!text.trim()) continue;
    out.push({ role: typeof o.role === 'string' ? o.role.slice(0, 40) : 'user', text: text.slice(0, 4_000) });
  }
  return out.slice(-4);
}

export async function hvosAsk(text: string, history: unknown, env: NodeJS.ProcessEnv = process.env): Promise<HvosAskResult> {
  const trimmed = text.trim();
  if (!trimmed) throw new HvosError('Ask Jarvis needs some text.', 'bad_response');
  const past = slimHistory(history);
  const res = await hvosCall('/api/ask', {
    method: 'POST',
    body: JSON.stringify(past.length ? { text: trimmed, history: past } : { text: trimmed }),
    timeoutMs: HVOS_TIMEOUTS.ask,
    env,
  });
  if (!res.ok) throw new HvosError(`3D Brain ask returned ${res.status}.`, 'http');
  const body = asRecord(await res.json().catch(() => null));
  if (!body || typeof body.say !== 'string') throw new HvosError('3D Brain ask did not return text.', 'bad_response');
  const engine = body.engine === 'codex' || body.engine === 'local' || body.engine === 'none' ? body.engine : null;
  return { say: body.say, needsRun: body.needsRun === true, engine };
}

/** Fire-and-forget. Failures are swallowed. Note bodies are never sent, only the short label. */
export function notifyHvosBrain(input: { hook: string; label: string; agent?: string }, env: NodeJS.ProcessEnv = process.env): void {
  if (!hvosEventsEnabled(env)) return;
  if (!resolveHvosBrainUrl(env.HVOS_BRAIN_URL).ok) return;
  const label = input.label.replace(/\s+/g, ' ').trim().slice(0, 180);
  const hook = input.hook.trim().slice(0, 80);
  if (!label || !hook) return;
  const payload = { hook_event_name: hook, prompt: label, agent_id: (input.agent ?? 'founderos').slice(0, 40) };
  void hvosCall('/api/event', { method: 'POST', body: JSON.stringify(payload), timeoutMs: HVOS_TIMEOUTS.event, env }).catch(() => {});
}
