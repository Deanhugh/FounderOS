'use client';

import { useEffect, useMemo, useState } from 'react';
import { SetupLink } from '@/components/SetupLink';
import type { RoastPageData } from '@/lib/roast-room/page-data';

type Session = NonNullable<RoastPageData['session']>;
type Mode = 'full' | 'quick';

function portrait(key: string, shape: 'base' | 'open' | 'mid') {
  return `/roast-room/portraits/${key}-${shape}.webp`;
}

function speaking(session: Session | null): Set<string> {
  const open = new Set<string>();
  for (const ev of session?.events ?? []) {
    if (ev.type === 'seat_start') open.add(ev.seat);
    if (ev.type === 'seat_done') open.delete(ev.seat);
  }
  return open;
}

function latestCard(session: Session | null, key: string): string {
  const cards = session?.state.cards;
  if (!cards) return '';
  return cards[3]?.[key]?.text || cards[2]?.[key]?.text || cards[1]?.[key]?.text || '';
}

export function RoastRoom({ initial }: { initial: RoastPageData }) {
  const [configured] = useState(initial.configured);
  const [message] = useState(initial.message);
  const [settings, setSettings] = useState(initial.settings);
  const [sessions, setSessions] = useState(initial.sessions);
  const [session, setSession] = useState<Session | null>(initial.session);
  const [mode, setMode] = useState<Mode>(initial.session?.mode ?? 'full');
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initial.session?.error ?? null);
  const [picked, setPicked] = useState<string | null>(null);
  const [seatModel, setSeatModel] = useState(initial.settings.seatModel);
  const [chairModel, setChairModel] = useState(initial.settings.chairModel);
  const [saved, setSaved] = useState(false);

  const running = session?.status === 'running';
  const estimate = initial.estimate[mode];
  const seated = session?.state.seats ?? [];
  const live = speaking(session);
  const verdict = session?.status === 'done' ? session.state.verdict : undefined;

  useEffect(() => {
    if (!session || session.status !== 'running') return;
    let stop = false;
    const tick = async () => {
      const res = await fetch(`/api/roast-room?id=${encodeURIComponent(session.id)}`);
      if (!res.ok || stop) return;
      const body = (await res.json()) as { session?: Session; sessions?: RoastPageData['sessions'] };
      if (body.session) {
        setSession(body.session);
        setError(body.session.error);
      }
      if (body.sessions) setSessions(body.sessions);
    };
    const timer = setInterval(() => void tick(), 1200);
    void tick();
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [session?.id, session?.status]);

  const spots = useMemo(() => {
    const n = initial.seats.length || 1;
    return initial.seats.map((seat, i) => {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      return { seat, left: 50 + 44 * Math.cos(angle), top: 50 + 40 * Math.sin(angle) };
    });
  }, [initial.seats]);

  async function convene() {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/roast-room', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'run', prompt, mode }),
    });
    const body = (await res.json()) as { id?: string; error?: string };
    setBusy(false);
    if (!res.ok || !body.id) {
      setError(body.error ?? 'The council could not start.');
      return;
    }
    window.history.replaceState(null, '', `/roast-room?session=${encodeURIComponent(body.id)}`);
    setSession({
      id: body.id,
      prompt,
      mode,
      status: 'running',
      title: prompt.slice(0, 80),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      phase: 'Starting',
      error: null,
      state: { prompt, mode, pick: false, board: [], seats: [], cards: { 1: {}, 2: {}, 3: {} }, scores: {}, rounds: [] },
      events: [],
      verdictMd: '',
      usage: { calls: 0, input: 0, output: 0 },
    });
  }

  async function saveModels() {
    setSaved(false);
    const res = await fetch('/api/roast-room', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'settings', seatModel, chairModel }),
    });
    const body = (await res.json()) as { settings?: { seatModel: string; chairModel: string }; error?: string };
    if (!res.ok || !body.settings) {
      setError(body.error ?? 'Those model ids were not saved.');
      return;
    }
    setSettings((s) => ({ ...s, seatModel: body.settings!.seatModel, chairModel: body.settings!.chairModel }));
    setSaved(true);
  }

  const pickedSeat = initial.seats.find((s) => s.key === picked) ?? null;
  const pickedText = pickedSeat && session ? latestCard(session, pickedSeat.key) : '';

  return (
    <div className="rr" data-roast-room="">
      <div className="rr-layout">
        <div>
          <div className="rr-room" data-roast="table">
            <div className="rr-felt" aria-hidden />
            {spots.map(({ seat, left, top }) => {
              const inRoom = !seated.length || seated.includes(seat.key);
              const shape = live.has(seat.key) ? 'open' : latestCard(session, seat.key) ? 'mid' : 'base';
              return (
                <button
                  key={seat.key}
                  type="button"
                  className="rr-seat"
                  data-seat={seat.key}
                  data-dim={inRoom ? 'no' : 'yes'}
                  style={{ left: `${left}%`, top: `${top}%` }}
                  onClick={() => setPicked(picked === seat.key ? null : seat.key)}
                  aria-pressed={picked === seat.key}
                >
                  <img src={portrait(seat.key, shape)} alt="" width={64} height={64} />
                  <span>{seat.short}</span>
                </button>
              );
            })}
            <div className="rr-center">
              {verdict ? (
                <div data-roast="verdict">
                  <p className="rr-kicker">Verdict</p>
                  <p className="rr-verdict-label">{verdict.label}</p>
                  <p className="rr-call">{verdict.call}</p>
                  <p className="rr-meta">
                    Confidence {verdict.confidence ?? '-'}/10
                    {verdict.support != null ? ` · Support ${verdict.support}/10` : ''}
                    {` · Spread ${verdict.spread}`}
                  </p>
                </div>
              ) : running ? (
                <div data-roast="running">
                  <p className="rr-kicker">In session</p>
                  <p className="rr-call">{session?.phase || 'The council is in session'}</p>
                </div>
              ) : !configured ? (
                <div data-roast="missing-key">
                  <p className="rr-kicker"><span className="rr-badge">Not configured</span></p>
                  <p className="rr-call">{message}</p>
                  <SetupLink href="/setup" hint="OPENAI_API_KEY" label="Set up" />
                </div>
              ) : (
                <form
                  data-roast="composer"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!busy && prompt.trim().length >= 10) void convene();
                  }}
                >
                  <label className="rr-kicker" htmlFor="rr-prompt">The question</label>
                  <textarea
                    id="rr-prompt"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Describe the decision. Include the constraint that actually matters."
                    rows={4}
                  />
                  <button type="submit" disabled={busy || prompt.trim().length < 10}>
                    {busy ? 'Starting' : 'Convene the council'}
                  </button>
                </form>
              )}
            </div>
          </div>

          {error && <p className="rr-error" role="alert">{error}</p>}

          {pickedSeat && (
            <section className="rr-detail">
              <h2>{pickedSeat.name}</h2>
              <p className="rr-muted">{pickedSeat.pillar}. {pickedSeat.question}</p>
              {pickedText ? <pre>{pickedText}</pre> : <p className="rr-muted">No card yet. This seat speaks once a council is in session.</p>}
            </section>
          )}

          {verdict && session && (
            <section className="rr-report" data-roast="report">
              <h2>The scored verdict</h2>
              {verdict.capped && <p>{verdict.override_note}</p>}
              <ul className="rr-scores">
                {(session.state.options ?? []).map((o) => (
                  <li key={o.id}>
                    <span>{o.id}. {o.label}</span>
                    <strong>{verdict.scores[o.id]?.score ?? '-'}</strong>
                  </li>
                ))}
              </ul>
              {verdict.ruinSeats.length > 0 && (
                <p>Ruin risk likely: {verdict.ruinSeats.join(', ')}.</p>
              )}
              <h3>Why</h3>
              <ul>{verdict.why.map((w, i) => <li key={i}>{w.point} ({w.seat}, {w.framework})</li>)}</ul>
              {verdict.conditions.length > 0 && (
                <>
                  <h3>Conditions</h3>
                  <ol>{verdict.conditions.map((c, i) => <li key={i}>{c}</li>)}</ol>
                </>
              )}
              {verdict.next_steps.length > 0 && (
                <>
                  <h3>What to do next</h3>
                  <ul>{verdict.next_steps.map((n, i) => <li key={i}>{n.when}: {n.action}</li>)}</ul>
                </>
              )}
              <p className="rr-actions">
                <a href={`/api/roast-room?id=${encodeURIComponent(session.id)}&format=pdf`}>Download PDF</a>
                <a href={`/api/roast-room?id=${encodeURIComponent(session.id)}&format=md`}>Download markdown</a>
              </p>
              <p className="rr-muted">{verdict.disclaimer}</p>
            </section>
          )}
        </div>

        <aside className="rr-side">
          <section>
            <h2>Before you run it</h2>
            <div className="rr-modes" role="group" aria-label="Council length">
              <button type="button" data-on={mode === 'full' ? 'yes' : 'no'} onClick={() => setMode('full')} disabled={running}>Full</button>
              <button type="button" data-on={mode === 'quick' ? 'yes' : 'no'} onClick={() => setMode('quick')} disabled={running}>Quick</button>
            </div>
            <p className="rr-calls" data-roast="estimate">About {estimate.calls} API calls</p>
            <p className="rr-muted">{estimate.detail}</p>
            <p className="rr-muted">{settings.priceNote}</p>
          </section>

          <section>
            <h2>Models</h2>
            <label>
              Seats
              <input value={seatModel} onChange={(e) => { setSeatModel(e.target.value); setSaved(false); }} aria-label="Seat model" />
            </label>
            <label>
              Chair
              <input value={chairModel} onChange={(e) => { setChairModel(e.target.value); setSaved(false); }} aria-label="Chair model" />
            </label>
            <button type="button" onClick={() => void saveModels()}>Save models</button>
            {saved && <p className="rr-muted">Saved. The next council uses {settings.seatModel} and {settings.chairModel}.</p>}
          </section>

          <section>
            <h2>Past councils</h2>
            {sessions.length === 0 ? (
              <p className="rr-muted">None yet. A finished council stays here so you can reopen it.</p>
            ) : (
              <ul className="rr-past">
                {sessions.map((s) => (
                  <li key={s.id}>
                    <a href={`/roast-room?session=${encodeURIComponent(s.id)}`}>{s.title || s.prompt.slice(0, 80)}</a>
                    <span>{s.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
      <p className="rr-foot">
        {initial.disclaimer}{' '}
        Advisors and brain files are from{' '}
        <a href="https://github.com/nateherkai/roast-room">Roast Room</a>
        {' '}(MIT, AI Automation Society). Private to this install. Nothing here is shared.
      </p>
    </div>
  );
}
