'use client';

import { useEffect, useState } from 'react';
import { SetupLink } from '@/components/SetupLink';

type Jarvis = {
  codex: boolean | null;
  codexDetail: string | null;
  tts: string | null;
  voiceInput: boolean | null;
  stt: string | null;
};

type Graph = {
  name: string | null;
  totals: { nodes: number; links: number; words: number } | null;
  bySource: { source: string; count: number | null }[];
  hubs: { label: string }[];
  warnings: string[];
};

type BrainEvent = { id: string; hook: string; label: string; ts: string | null };

type Panel = {
  state: 'connected' | 'not_connected' | 'not_configured';
  detail: string;
  jarvis?: Jarvis;
  graph: Graph | null;
  graphError: string | null;
  events: BrainEvent[] | null;
  eventsError: string | null;
};

async function loadPanel(): Promise<Panel> {
  const res = await fetch('/api/brain/hvos');
  const body = (await res.json()) as Panel & { error?: string };
  if (!res.ok) throw new Error(typeof body.error === 'string' ? body.error : '3D Brain status failed.');
  return body;
}

/** Status, graph summary, recent events, and Ask Jarvis. Numbers appear only after a real answer. */
export function HvosBrainPanel() {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [history, setHistory] = useState<{ role: string; text: string }[]>([]);
  const [say, setSay] = useState<string | null>(null);
  const [askError, setAskError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function refresh() {
    setLoadError(null);
    setPanel(null);
    void loadPanel()
      .then(setPanel)
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : '3D Brain status failed.'));
  }

  useEffect(() => {
    refresh();
  }, []);

  async function ask() {
    const question = text.trim();
    if (!question || busy) return;
    setBusy(true);
    setSay(null);
    setAskError(null);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 135_000);
    try {
      const res = await fetch('/api/brain/hvos/ask', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: question, history }),
        signal: ctrl.signal,
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; say?: string; error?: string };
      if (!res.ok || !body.ok || typeof body.say !== 'string') {
        setAskError(typeof body.error === 'string' ? body.error : `3D Brain ask failed (${res.status}).`);
        return;
      }
      const reply = body.say;
      setSay(reply);
      setText('');
      setHistory((prev) => [...prev, { role: 'user', text: question }, { role: 'jarvis', text: reply }].slice(-4));
    } catch (err) {
      setAskError(err instanceof Error && err.name === 'AbortError' ? '3D Brain did not answer within 130s.' : 'Could not reach Ask Jarvis.');
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  const connected = panel?.state === 'connected';

  return (
    <section className="mt-5 rounded-lg-t border border-os-border bg-os-surface p-6" data-hvos-brain="">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium">3D Brain</h2>
        {panel && (
          <span className="text-[12px] text-os-muted">{connected ? 'Connected' : panel.state === 'not_configured' ? 'Not configured' : 'Not connected'}</span>
        )}
      </div>

      {!panel && !loadError && <p className="mt-3 text-[12.5px] text-os-dim">Checking 3D Brain…</p>}
      {loadError && <p className="mt-3 text-[12.5px] text-os-dim">{loadError}</p>}
      {panel && <p className="mt-3 text-[12.5px] text-os-dim">{panel.detail}</p>}
      {panel?.state === 'not_configured' && (
        <div className="mt-3">
          <SetupLink href="/setup" hint="HVOS_BRAIN_URL" />
        </div>
      )}
      {panel && panel.state !== 'connected' && (
        <button type="button" className="c-btn mt-3" onClick={refresh}>
          Check again
        </button>
      )}

      {connected && panel?.jarvis && (
        <p className="mt-3 text-[12.5px] text-os-muted">
          {panel.jarvis.codex === null ? 'Codex was not reported.' : panel.jarvis.codex ? 'Codex is available.' : 'Codex is not available.'}
          {panel.jarvis.codexDetail ? ` ${panel.jarvis.codexDetail}` : ''}
        </p>
      )}

      {connected && panel?.graphError && <p className="mt-4 text-[12.5px] text-os-dim">{panel.graphError}</p>}
      {connected && panel?.graph && (
        <div className="mt-4">
          <h3 className="text-[12.5px] font-medium">Graph</h3>
          {panel.graph.name && <p className="mt-1 text-[12px] text-os-dim">{panel.graph.name}</p>}
          {panel.graph.totals ? (
            <p className="mt-1 text-[12.5px] text-os-muted">
              {panel.graph.totals.nodes.toLocaleString('en-US')} nodes · {panel.graph.totals.links.toLocaleString('en-US')} links · {panel.graph.totals.words.toLocaleString('en-US')} words
            </p>
          ) : (
            <p className="mt-1 text-[12.5px] text-os-dim">The graph response did not include totals.</p>
          )}
          {panel.graph.bySource.length > 0 && (
            <ul className="mt-2 space-y-1 text-[12.5px] text-os-dim">
              {panel.graph.bySource.map((source) => (
                <li key={source.source}>
                  {source.source}
                  {source.count !== null ? ` · ${source.count.toLocaleString('en-US')}` : ''}
                </li>
              ))}
            </ul>
          )}
          {panel.graph.hubs.length > 0 && (
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-[12.5px] text-os-dim">
              {panel.graph.hubs.map((hub) => (
                <li key={hub.label}>{hub.label}</li>
              ))}
            </ol>
          )}
          {panel.graph.warnings.map((warning) => (
            <p key={warning} className="mt-1 text-[12px] text-os-dim">
              {warning}
            </p>
          ))}
        </div>
      )}

      {connected && (
        <div className="mt-4">
          <h3 className="text-[12.5px] font-medium">Recent events</h3>
          {panel?.eventsError && <p className="mt-1 text-[12.5px] text-os-dim">{panel.eventsError}</p>}
          {panel?.events && panel.events.length === 0 && <p className="mt-1 text-[12.5px] text-os-dim">No recent events.</p>}
          {panel?.events && panel.events.length > 0 && (
            <ul className="mt-2 space-y-2">
              {panel.events.map((ev) => (
                <li key={ev.id} className="text-[12.5px] text-os-dim">
                  <span className="text-os-muted">{ev.hook || 'event'}</span>
                  {ev.label ? ` · ${ev.label}` : ''}
                  {ev.ts ? ` · ${ev.ts}` : ''}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {connected && (
        <form
          className="mt-4 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void ask();
          }}
        >
          <label className="text-[12px] text-os-dim" htmlFor="ask-jarvis">
            Ask Jarvis
          </label>
          <textarea
            id="ask-jarvis"
            value={text}
            rows={3}
            onChange={(e) => setText(e.target.value)}
            disabled={busy}
            className="rounded-md-t border border-os-border bg-transparent px-3 py-2 text-[13px] text-os-text outline-none"
          />
          <button type="submit" className="c-btn w-fit" disabled={busy || !text.trim()}>
            {busy ? 'Asking…' : 'Ask Jarvis'}
          </button>
          {askError && <p className="text-[12.5px] text-os-dim">{askError}</p>}
          {say !== null && <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-os-text">{say}</p>}
        </form>
      )}
    </section>
  );
}
