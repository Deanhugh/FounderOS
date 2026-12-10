import { afterEach, describe, expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  HVOS_ALLOWED_PATHS,
  HVOS_FORBIDDEN_PATHS,
  HVOS_TIMEOUTS,
  hvosAsk,
  hvosCall,
  hvosJarvisStatus,
  hvosPanel,
  hvosPathAllowed,
  notifyHvosBrain,
  parseSseHello,
  resolveHvosBrainUrl,
  summarizeGraph,
} from '@/lib/connectors/hvos-brain';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const JARVIS = {
  codex: true,
  codexDetail: 'ready',
  tts: 'local',
  ttsBaseUrl: 'http://127.0.0.1:4650',
  ttsVoice: 'alloy',
  ttsModel: 'voice',
  ttsRejectedRemote: false,
  voiceInput: true,
  stt: 'local',
  edits: false,
};

function headersOf(init?: RequestInit): Headers {
  return new Headers(init?.headers);
}

describe('HVOS_BRAIN_URL', () => {
  test('defaults to loopback, accepts only those hosts, and off disables it', () => {
    expect(resolveHvosBrainUrl(undefined)).toEqual({ ok: true, base: 'http://127.0.0.1:4640', hostHeader: '127.0.0.1:4640' });
    expect(resolveHvosBrainUrl('')).toEqual({ ok: true, base: 'http://127.0.0.1:4640', hostHeader: '127.0.0.1:4640' });
    expect(resolveHvosBrainUrl('http://localhost:4640')).toMatchObject({ ok: true, hostHeader: 'localhost:4640' });
    expect(resolveHvosBrainUrl('http://[::1]:4640')).toMatchObject({ ok: true, base: 'http://[::1]:4640', hostHeader: '[::1]:4640' });
    for (const raw of ['off', ' OFF ', 'off']) {
      const found = resolveHvosBrainUrl(raw);
      expect(found.ok).toBe(false);
      if (!found.ok) expect(found.reason).toBe('off');
    }
    for (const raw of [
      'https://127.0.0.1:4640',
      'http://8.8.8.8:4640',
      'http://127.0.0.2:4640',
      'http://localhost.evil.com:4640',
      'http://127.0.0.1:4640/brain',
      'http://127.0.0.1',
      'http://user:pass@127.0.0.1:4640',
      'not a url',
    ]) {
      const found = resolveHvosBrainUrl(raw);
      expect(found.ok, raw).toBe(false);
      if (!found.ok) expect(found.reason).toBe('invalid');
    }
  });
});

describe('status, graph, events, and ask', () => {
  test('connected only after GET /api/jarvis, with Host set and no Origin', async () => {
    vi.stubEnv('HVOS_BRAIN_URL', 'http://127.0.0.1:4640');
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const headers = headersOf(init);
      expect(headers.get('host')).toBe('127.0.0.1:4640');
      expect(headers.get('origin')).toBeNull();
      expect(String(url)).toBe('http://127.0.0.1:4640/api/jarvis');
      return new Response(JSON.stringify(JARVIS), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const status = await hvosJarvisStatus();
    expect(status.state).toBe('connected');
    expect(status.jarvis?.codex).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('a refused or unreachable brain is not connected, and off is not configured', async () => {
    vi.stubEnv('HVOS_BRAIN_URL', 'http://127.0.0.1:4640');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 403 })));
    const refused = await hvosJarvisStatus();
    expect(refused.configured).toBe(true);
    expect(refused.state).toBe('not_connected');
    expect(refused.detail).toMatch(/Not connected/);
    expect(refused.detail).toMatch(/403/);
    expect(refused.jarvis).toBeUndefined();

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('connect ECONNREFUSED');
    }));
    const down = await hvosJarvisStatus();
    expect(down.state).toBe('not_connected');
    expect(down.detail).toMatch(/ECONNREFUSED/);

    vi.stubEnv('HVOS_BRAIN_URL', 'off');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const off = await hvosJarvisStatus();
    expect(off).toMatchObject({ configured: false, state: 'not_configured' });
    expect(off.detail).toMatch(/off/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('graph summary and recent events come from the mocked brain, and /api/run is never called', async () => {
    vi.stubEnv('HVOS_BRAIN_URL', 'http://localhost:4640');
    let cancelled = false;
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      urls.push(String(url));
      expect(headersOf(init).get('host')).toBe('localhost:4640');
      expect(headersOf(init).get('origin')).toBeNull();
      if (String(url).endsWith('/api/jarvis')) return new Response(JSON.stringify(JARVIS), { status: 200 });
      if (String(url).endsWith('/api/graph')) {
        return new Response(JSON.stringify({
          brain: { name: 'Demo' },
          generatedAt: '2026-12-10T00:00:00Z',
          nodes: [{ path: 'notes/secret-path.md' }],
          inventory: {
            totals: { nodes: 3, links: 2, words: 40 },
            bySource: { vault: 2, store: 1 },
            hubs: [{ label: 'notes/hub.md' }, { name: 'second' }],
          },
          warnings: ['one warning'],
        }), { status: 200 });
      }
      if (String(url).endsWith('/api/events')) {
        const stream = new ReadableStream({
          start(controller) {
            const body = [
              ': ping\n\n',
              'data: {"type":"hello","catchup":[{"id":"e1","hook":"Stop","label":"saved","paths":["notes/secret-path.md"],"ts":"2026-12-10T00:00:00Z"}]}\n\n',
              'data: {"type":"event","ev":{"id":"later","label":"should not be required"}}\n\n',
            ].join('');
            controller.enqueue(new TextEncoder().encode(body));
          },
          cancel() {
            cancelled = true;
          },
        });
        return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
      }
      throw new Error(`unexpected ${url}`);
    }));

    const panel = await hvosPanel();
    expect(panel.state).toBe('connected');
    expect(panel.graph?.totals).toEqual({ nodes: 3, links: 2, words: 40 });
    expect(panel.graph?.bySource).toEqual([
      { source: 'vault', count: 2 },
      { source: 'store', count: 1 },
    ]);
    expect(panel.graph?.hubs.map((h) => h.label)).toEqual(['notes/hub.md', 'second']);
    expect(panel.graph?.warnings).toEqual(['one warning']);
    expect(JSON.stringify(panel.graph)).not.toContain('secret-path');
    expect(panel.events).toEqual([{ id: 'e1', hook: 'Stop', label: 'saved', ts: '2026-12-10T00:00:00Z', ok: null }]);
    expect(panel.events?.[0]).not.toHaveProperty('paths');
    expect(cancelled).toBe(true);
    expect(urls.some((url) => url.includes('/api/run'))).toBe(false);
    expect(urls).toEqual([
      'http://localhost:4640/api/jarvis',
      'http://localhost:4640/api/graph',
      'http://localhost:4640/api/events',
    ]);
  });

  test('ask posts the text and the last four history turns and returns say without a task', async () => {
    vi.stubEnv('HVOS_BRAIN_URL', 'http://127.0.0.1:4640');
    const history = Array.from({ length: 6 }, (_, i) => ({ role: 'user', text: `turn ${i}`, secret: 'nope' }));
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      expect(String(url)).toBe('http://127.0.0.1:4640/api/ask');
      expect(init?.method).toBe('POST');
      expect(headersOf(init).get('origin')).toBeNull();
      const body = JSON.parse(String(init?.body)) as { text: string; history: { role: string; text: string; secret?: string }[] };
      expect(body.text).toBe('What is the vault?');
      expect(body.history.map((item) => item.text)).toEqual(['turn 2', 'turn 3', 'turn 4', 'turn 5']);
      expect(body.history.every((item) => item.secret === undefined)).toBe(true);
      return new Response(JSON.stringify({ say: 'Just the say text.', needsRun: true, task: 'edit the vault', taskId: 't1', engine: 'codex' }), { status: 200 });
    }));
    const result = await hvosAsk('What is the vault?', history);
    expect(result).toEqual({ say: 'Just the say text.', needsRun: true, engine: 'codex' });
    expect(result).not.toHaveProperty('task');
    expect(result).not.toHaveProperty('taskId');
  });

  test('forbidden paths never reach fetch, and calls time out without retrying', async () => {
    vi.stubEnv('HVOS_BRAIN_URL', 'http://127.0.0.1:4640');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    for (const blocked of HVOS_FORBIDDEN_PATHS) {
      expect(hvosPathAllowed(blocked)).toBe(false);
      await expect(hvosCall(blocked, { timeoutMs: 50 })).rejects.toThrow(/Refusing/);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(HVOS_TIMEOUTS.ask).toBe(130_000);
    expect(HVOS_TIMEOUTS.status).toBeLessThanOrEqual(5_000);
    expect(HVOS_TIMEOUTS.event).toBeLessThanOrEqual(1_000);

    vi.stubGlobal('fetch', (_url: string, init?: RequestInit) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const started = Date.now();
    await expect(hvosCall('/api/jarvis', { timeoutMs: 40 })).rejects.toThrow(/did not answer/);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  test('optional event posts are skipped unless HVOS_BRAIN_EVENTS=on', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('HVOS_BRAIN_URL', 'http://127.0.0.1:4640');
    vi.stubEnv('HVOS_BRAIN_EVENTS', '');
    notifyHvosBrain({ hook: 'UserPromptSubmit', label: 'Wizard: plan the week' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubEnv('HVOS_BRAIN_EVENTS', 'on');
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      expect(String(url)).toBe('http://127.0.0.1:4640/api/event');
      const body = JSON.parse(String(init?.body)) as { hook_event_name: string; prompt: string; cwd?: string };
      expect(body.hook_event_name).toBe('UserPromptSubmit');
      expect(body.prompt.length).toBeLessThanOrEqual(180);
      expect(body).not.toHaveProperty('cwd');
      return new Response(null, { status: 204 });
    }));
    notifyHvosBrain({ hook: 'UserPromptSubmit', label: `Wizard: ${'x'.repeat(500)}` });
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.length).toBeGreaterThan(0));
  });

  test('a graph without totals is not filled in with zeros', () => {
    const parsed = summarizeGraph({ brain: { name: 'Demo' }, inventory: { bySource: {} } });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.summary.totals).toBeNull();
  });

  test('the hello frame is read out of the event stream and ping comments are ignored', () => {
    const hello = parseSseHello(': ping\n\ndata: {"type":"hello","catchup":[{"hook":"Stop","label":"hi"}]}\n\n');
    expect(hello?.catchup).toEqual([{ hook: 'Stop', label: 'hi' }]);
    expect(parseSseHello(': ping\n\n')).toBeNull();
  });
});

describe('routes', () => {
  test('GET /api/brain/hvos reports not configured when the brain is off, without calling fetch', async () => {
    vi.stubEnv('HVOS_BRAIN_URL', 'off');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { GET } = await import('@/app/api/brain/hvos/route');
    const res = await GET(new Request('http://localhost/api/brain/hvos'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.state).toBe('not_configured');
    expect(body.graph).toBeNull();
    expect(body.events).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('POST /api/brain/hvos/ask proxies say and never returns a run task', async () => {
    vi.stubEnv('HVOS_BRAIN_URL', 'http://127.0.0.1:4640');
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ say: 'hello from jarvis', needsRun: true, task: 'run', taskId: 'nope', engine: 'local' }), { status: 200 });
    }));
    const { POST } = await import('@/app/api/brain/hvos/ask/route');
    const blocked = await POST(new Request('http://localhost/api/brain/hvos/ask', {
      method: 'POST',
      headers: { host: 'evil.example', 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'hi' }),
    }));
    expect(blocked.status).toBe(403);
    expect(urls).toEqual([]);

    const res = await POST(new Request('http://127.0.0.1:4100/api/brain/hvos/ask', {
      method: 'POST',
      headers: { host: '127.0.0.1:4100', origin: 'http://127.0.0.1:4100', 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'hi' }),
    }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, say: 'hello from jarvis', needsRun: true, engine: 'local' });
    expect(urls).toEqual(['http://127.0.0.1:4640/api/ask']);
  });

  test('the client and the panel do not call /api/run', () => {
    const root = process.cwd();
    expect(HVOS_ALLOWED_PATHS.some((p) => (HVOS_FORBIDDEN_PATHS as readonly string[]).includes(p))).toBe(false);
    const panel = readFileSync(path.join(root, 'components/brain/HvosBrainPanel.tsx'), 'utf8');
    const askRoute = readFileSync(path.join(root, 'app/api/brain/hvos/ask/route.ts'), 'utf8');
    expect(panel).not.toMatch(/\/api\/run/);
    expect(panel).not.toMatch(/>\s*Run\s*</);
    expect(askRoute).not.toMatch(/hvosCall\(\s*['"]\/api\/run/);
    expect(panel).toContain('Ask Jarvis');
    expect(panel).toContain('Not connected');
    expect(readFileSync(path.join(root, 'components/vault/SaveToSecondBrain.tsx'), 'utf8')).toContain('Save to Second Brain');
  });
});
