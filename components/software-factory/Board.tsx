'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SetupLink } from '@/components/SetupLink';
import { SampleBanner } from '@/components/gtm/bits';
import { setupHrefFor } from '@/lib/integrations-catalog';
import type { CiStatus, FactoryBoardPayload, FactoryCard, LaneDef } from '@/lib/software-factory/types';

function CiBadge({ ci }: { ci: CiStatus }) {
  if (ci === 'none') return null;
  const tone = ci === 'passing' ? 'text-os-ok border-os-ok/40' : ci === 'failing' ? 'text-os-err border-os-err/40' : 'text-os-warn border-os-warn/40';
  const label = ci === 'passing' ? 'CI passing' : ci === 'failing' ? 'CI failing' : 'CI pending';
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] ${tone}`}>{label}</span>;
}

function CardView({ card }: { card: FactoryCard }) {
  return (
    <article className="rounded-lg-t border border-os-border bg-os-surface p-3">
      <h3 className="text-[13.5px] font-medium leading-snug text-os-text">{card.title}</h3>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="rounded-full border border-os-border px-2 py-0.5 text-[11px] text-os-muted">{card.projectName}</span>
        {card.repo && <span className="font-mono text-[11px] text-os-dim">{card.repo}</span>}
      </div>
      <p className="mt-2 text-[12px] text-os-muted">{card.assignee ?? 'Unassigned'}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {card.linearUrl && card.linearId && (
          <a href={card.linearUrl} className="text-[12px] text-os-accent hover:underline" target="_blank" rel="noreferrer">
            {card.linearId}
          </a>
        )}
        {card.prUrl && card.prNumber != null && (
          <a href={card.prUrl} className="text-[12px] text-os-accent hover:underline" target="_blank" rel="noreferrer">
            PR {card.prNumber}
          </a>
        )}
        <CiBadge ci={card.ci} />
      </div>
    </article>
  );
}

function LaneColumn({ lane, cards }: { lane: LaneDef; cards: FactoryCard[] }) {
  return (
    <section
      className={`flex w-[240px] shrink-0 flex-col rounded-lg-t border bg-os-surface ${
        lane.howardGate ? 'border-os-accent' : 'border-os-border'
      }`}
    >
      <header className="border-b border-os-border px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-medium text-os-text">{lane.label}</h2>
          <span className="font-mono text-[12px] text-os-muted">{cards.length}</span>
        </div>
        <p className="mt-1 text-[11px] text-os-dim">
          {lane.ownerRole}
          {lane.ownerBots.filter((b) => b !== lane.ownerRole).length
            ? ` · ${lane.ownerBots.filter((b) => b !== lane.ownerRole).join(', ')}`
            : ''}
        </p>
        {lane.howardGate && <p className="mt-1 text-[11px] font-medium text-os-accent">Howard gate</p>}
      </header>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-2">
        {cards.length === 0 ? <p className="px-1 py-4 text-[12px] text-os-dim">No cards</p> : cards.map((c) => <CardView key={c.id} card={c} />)}
      </div>
    </section>
  );
}

export function SoftwareFactoryBoard({ initial }: { initial: FactoryBoardPayload }) {
  const router = useRouter();
  const [project, setProject] = useState('all');
  const cards = useMemo(
    () => (project === 'all' ? initial.cards : initial.cards.filter((c) => c.projectId === project)),
    [initial.cards, project],
  );
  const byLane = useMemo(() => {
    const map = new Map<string, FactoryCard[]>();
    for (const lane of initial.lanes) map.set(lane.id, []);
    for (const card of cards) map.get(card.lane)?.push(card);
    return map;
  }, [cards, initial.lanes]);

  const synced = initial.syncedAt.replace('T', ' ').slice(0, 19);

  return (
    <div>
      {initial.banner && <SampleBanner text={initial.banner} />}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] text-os-text">
            {initial.source === 'sample' ? 'Sample' : initial.source === 'live' ? 'Live' : 'Partial'}
          </span>
          <span className="text-[12px] text-os-muted">Last synced {synced} UTC</span>
          <span className="text-[12px] text-os-dim">
            Auto-merge {initial.autoMerge.enabled ? 'on' : 'off'} · {initial.autoMerge.revertMinutes} min revert
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/software-factory/map" className="text-[12px] text-os-accent hover:underline">
            Process map
          </Link>
          <button type="button" onClick={() => router.refresh()} className="text-[12px] text-os-muted hover:text-os-text">
            Refresh
          </button>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        {initial.sources.linear !== 'live' && (
          <span className="inline-flex items-center gap-2 text-[12px] text-os-muted">
            Linear not configured
            <SetupLink href={setupHrefFor('linear')} hint="LINEAR_API_KEY" />
          </span>
        )}
        {initial.sources.github !== 'live' && (
          <span className="inline-flex items-center gap-2 text-[12px] text-os-muted">
            GitHub not configured
            <SetupLink href={setupHrefFor('github')} hint="GITHUB_TOKEN" />
          </span>
        )}
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Projects">
        <button
          type="button"
          role="tab"
          aria-selected={project === 'all'}
          onClick={() => setProject('all')}
          className={`rounded-full border px-3 py-1 text-[12px] ${
            project === 'all' ? 'border-os-accent text-os-text' : 'border-os-border text-os-muted'
          }`}
        >
          All
        </button>
        {initial.projects.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={project === p.id}
            onClick={() => setProject(p.id)}
            className={`rounded-full border px-3 py-1 text-[12px] ${
              project === p.id ? 'border-os-accent text-os-text' : 'border-os-border text-os-muted'
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className="flex items-start gap-3 overflow-x-auto pb-4">
        {initial.lanes.map((lane) => (
          <LaneColumn key={lane.id} lane={lane} cards={byLane.get(lane.id) ?? []} />
        ))}
      </div>
      <p className="text-[12px] text-os-dim">Read-only board. Nothing here merges, deploys, or comments.</p>
    </div>
  );
}
