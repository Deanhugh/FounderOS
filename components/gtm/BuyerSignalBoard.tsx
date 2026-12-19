'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { BuyerPerson, BuyerSignalRun, GtmBoardPayload } from '@/lib/gtm/schema';
import { Badge, BarRow, PipelineList, Pill, ProbBar, RunSelect, SampleBanner, SpendHoldNote, SpendPair, initials } from '@/components/gtm/bits';

const KEPT = 0.7;
const TIERS = [
  { id: 'all', label: 'All tiers' },
  { id: 'decision_maker', label: 'Decision Maker' },
  { id: 'user', label: 'User' },
  { id: 'not_lead', label: 'Not a lead' },
] as const;

export function BuyerSignalBoard({ initial }: { initial: GtmBoardPayload<BuyerSignalRun> }) {
  const router = useRouter();
  const run = initial.run;
  const [role, setRole] = useState<string>('all');
  const [tier, setTier] = useState<(typeof TIERS)[number]['id']>('all');
  const [openId, setOpenId] = useState<string | null>(run.people[0]?.id ?? null);

  const roles = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of run.people) counts.set(p.role, (counts.get(p.role) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [run.people]);

  const people = useMemo(() => {
    return run.people
      .filter((p) => (role === 'all' ? true : p.role === role))
      .filter((p) => (tier === 'all' ? true : p.tier === tier))
      .sort((a, b) => b.fit - a.fit);
  }, [run.people, role, tier]);

  const selected = run.people.find((p) => p.id === openId) ?? people[0] ?? null;
  const maxTier = Math.max(run.summary.decisionMakers, run.summary.users, run.summary.notLeads, 1);

  return (
    <div>
      {initial.banner && <SampleBanner text={initial.banner} />}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12.5px] text-os-muted">
          Relevant LinkedIn post commenters, Jev qualify and score, Treg enrich. Query: {run.query || '—'}.
        </p>
        <RunSelect
          runs={initial.runs}
          value={run.id}
          onChange={(id) => router.push(`/buyer-signal?run=${encodeURIComponent(id)}`)}
        />
      </div>
      <SpendHoldNote>
        Live Treg and Jev scoring is paused while the spend hold is active. This board reads vault runs from
        gtm-runs/buyer-signal/*.json. Until those files exist, the labelled sample below is shown.
      </SpendHoldNote>

      <div className="grid gap-3 xl:grid-cols-[260px_minmax(0,1.2fr)_minmax(280px,0.9fr)]">
        <section className="rounded-lg-t border border-os-border bg-os-surface p-3">
          <h2 className="text-[15px] font-medium text-os-text">
            Analysed {run.summary.postsAnalyzed} posts & {run.summary.peopleRanked} people
          </h2>
          <SpendPair jev={run.spend.jevUsd} treg={run.spend.tregUsd} />
          <BarRow label="Decision Maker" hint="fit ≥ 1.5 · heads, VPs, founders" value={run.summary.decisionMakers} max={maxTier} />
          <BarRow label="User" hint="fit ≥ 0.8 · ICs in growth, ops, data" value={run.summary.users} max={maxTier} tone="warn" />
          <BarRow label="Not a lead" hint="students, recruiters, agencies, vendors" value={run.summary.notLeads} max={maxTier} tone="dim" />
          <h3 className="mb-2 mt-4 text-[11px] uppercase tracking-[0.08em] text-os-dim">Pipeline</h3>
          <PipelineList steps={run.pipeline} />
        </section>

        <section className="rounded-lg-t border border-os-border bg-os-surface p-3">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-medium text-os-text">Fetch LinkedIn posts around “{run.query || 'topic'}”</h2>
            <span className="text-[11px] text-os-dim">{run.posts.length} shown</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {run.posts.map((post) => {
              const kept = post.onTopic >= KEPT;
              return (
                <article
                  key={post.id}
                  className={`rounded-lg-t border p-3 ${kept ? 'border-os-ok/40 bg-os-ok/5' : 'border-os-border bg-os-bg'}`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Badge tone={kept ? 'ok' : 'muted'}>
                      jev · on topic {post.onTopic.toFixed(2)}
                      {kept ? '' : ' · dropped'}
                    </Badge>
                    <span className="text-[11px] text-os-dim">{post.postedAgo}</span>
                  </div>
                  <div className="flex gap-2">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-os-surface3 text-[11px] text-os-text">
                      {initials(post.author)}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-os-text">{post.author}</div>
                      <div className="truncate text-[11.5px] text-os-muted">{post.headline}</div>
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-5 text-[12.5px] leading-5 text-os-muted">{post.excerpt}</p>
                  <div className="mt-2 flex gap-3 text-[11px] text-os-dim">
                    <span>{post.reactions} reactions</span>
                    <span>{post.comments} comments</span>
                    <span>{post.reposts} reposts</span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="rounded-lg-t border border-os-border bg-os-surface p-3">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-medium text-os-text">Qualify & enrich commenters</h2>
            <span className="text-[11px] text-os-dim">
              {people.length} shown of {run.summary.peopleRanked}
            </span>
          </div>
          <div className="mb-2 flex flex-wrap gap-1">
            <Pill active={role === 'all'} onClick={() => setRole('all')}>
              all roles
            </Pill>
            {roles.map(([r, n]) => (
              <Pill key={r} active={role === r} onClick={() => setRole(r)}>
                {r} {n}
              </Pill>
            ))}
          </div>
          <div className="mb-3 flex flex-wrap gap-1">
            {TIERS.map((t) => (
              <Pill key={t.id} active={tier === t.id} onClick={() => setTier(t.id)}>
                {t.label}
              </Pill>
            ))}
          </div>
          <ul className="max-h-[520px] space-y-1 overflow-auto">
            {people.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(p.id)}
                  className={`flex w-full items-start gap-2 rounded-md-t border px-2 py-1.5 text-left ${
                    selected?.id === p.id ? 'border-os-accent bg-os-accent/10' : 'border-transparent hover:bg-os-surface2'
                  }`}
                >
                  <span className="mt-0.5 font-mono text-[12px] text-os-ok">{p.fit.toFixed(2)}</span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-os-surface3 text-[10px]">
                    {initials(p.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] text-os-text">
                      {p.name}{' '}
                      <span className="text-os-dim">{p.email ?? 'no email yet'}</span>
                    </span>
                    <span className="block truncate text-[11px] text-os-muted">{p.headline}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <Badge>{p.role}</Badge>
                    <span className="mt-1 block text-[10px] text-os-dim">{p.signal}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {selected && <PersonDrawer person={selected} />}
        </section>
      </div>
    </div>
  );
}

function PersonDrawer({ person }: { person: BuyerPerson }) {
  return (
    <aside className="mt-3 rounded-lg-t border border-os-border bg-os-bg p-3">
      <div className="text-[14px] font-medium text-os-text">{person.name}</div>
      <div className="text-[12px] text-os-muted">{person.headline}</div>
      {person.company && <div className="text-[12px] text-os-dim">{person.company}</div>}
      <div className="mt-2 flex flex-wrap gap-1">
        <Badge tone="accent">fit {person.fit.toFixed(2)}</Badge>
        <Badge>{person.signal}</Badge>
        <Badge>{person.country}</Badge>
        {person.email && <Badge tone="ok">{person.email}</Badge>}
      </div>
      <div className="mt-3">
        <ProbBar label="Decision maker" value={person.probabilities.decisionMaker} />
        <ProbBar label="User" value={person.probabilities.user} />
        <ProbBar label="Not a lead" value={person.probabilities.notLead} />
      </div>
      <ul className="mt-2 list-disc space-y-1 pl-4 text-[12px] text-os-muted">
        {person.signals.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-1">
        {person.country === 'Canada' && person.compliance.caslCheck && <Badge tone="warn">Canada — CASL check</Badge>}
        {person.country === 'US' && person.compliance.usNoContact && <Badge tone="warn">US — No-contact</Badge>}
        {person.compliance.dncChecked && <Badge tone="ok">DNC checked</Badge>}
      </div>
      <p className="mt-2 text-[11px] text-os-dim">Signals and emails come from the run file. This drawer does not start a live Treg call.</p>
    </aside>
  );
}
