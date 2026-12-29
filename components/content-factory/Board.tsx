'use client';

import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { SetupLink } from '@/components/SetupLink';
import { CONTENT_LANES, type ContentCard, type ContentFactoryBoard, type ContentProjectFilter } from '@/lib/content-factory/types';
import { LANE_OWNERS, laneCounts } from '@/lib/content-factory/lanes';
import { PROJECT_TABS, filterCardsByProject, projectToken } from '@/lib/content-factory/projects';

function formatSynced(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString();
}

function ProjectChip({ card }: { card: ContentCard }) {
  const token = projectToken(card.project);
  return (
    <span
      className="inline-flex max-w-full truncate rounded-full border px-2 py-0.5 text-[11px]"
      style={{ borderColor: `var(${token})`, color: `var(${token})` }}
    >
      {card.project ?? 'Unassigned'}
    </span>
  );
}

export function ContentFactoryBoardView({ initial }: { initial: ContentFactoryBoard }) {
  const [board, setBoard] = useState(initial);
  const [project, setProject] = useState<ContentProjectFilter>('All');
  const [busy, setBusy] = useState(false);

  const cards = useMemo(() => filterCardsByProject(board.cards, project), [board.cards, project]);
  const counts = useMemo(() => laneCounts(cards), [cards]);

  async function refresh() {
    setBusy(true);
    try {
      const res = await fetch('/api/content-factory');
      const next = (await res.json()) as ContentFactoryBoard;
      if (next?.ok) setBoard(next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {board.banner && (
        <div role="status" className="mb-4 rounded-lg-t border border-os-warn/40 bg-os-surface2 px-3 py-2 text-[13px] font-medium text-os-warn">
          {board.banner}
        </div>
      )}
      {board.error && (
        <p className="mb-3 text-[12.5px] text-os-err">{board.error}</p>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-os-border bg-os-surface px-3 py-1 text-[12.5px] text-os-text">
            {board.source === 'notion' ? 'Notion calendar' : 'Example data'}
          </span>
          {!board.canWrite && (
            <>
              <span className="rounded-full border border-os-border px-2 py-0.5 text-[11px] text-os-muted">Not configured</span>
              <SetupLink href={board.setupHref} hint="Set NOTION_API_KEY and share the content calendar" />
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-os-muted">
          <span>Last synced {formatSynced(board.lastSynced)}</span>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={busy}
            className="cf-btn"
          >
            <RefreshCw size={13} aria-hidden />
            Refresh
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Project">
        {PROJECT_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={project === tab}
            onClick={() => setProject(tab)}
            className={`rounded-full border px-3 py-1 text-[12.5px] ${
              project === tab ? 'border-os-accent bg-os-surface2 text-os-text' : 'border-os-border text-os-muted hover:text-os-text'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="flex gap-3 overflow-x-auto pb-3">
        {CONTENT_LANES.map((lane) => {
          const laneCards = cards.filter((card) => card.stage === lane);
          const owner = LANE_OWNERS[lane];
          return (
            <section key={lane} className="flex w-[240px] shrink-0 flex-col rounded-lg-t border border-os-border bg-os-surface">
              <header className="border-b border-os-hairline px-3 py-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-[13px] font-medium text-os-text">{lane}</h2>
                  <span className="font-mono text-[12px] text-os-muted">{counts[lane]}</span>
                </div>
                {owner && <p className="mt-1 text-[11px] text-os-dim">{owner}</p>}
              </header>
              <div className="flex flex-1 flex-col gap-2 p-2">
                {laneCards.length === 0 && <p className="px-1 py-3 text-[12px] text-os-dim">No cards</p>}
                {laneCards.map((card) => (
                  <article key={card.id} className="rounded-lg-t border border-os-border bg-os-surface p-2">
                    <h3 className="text-[13px] font-medium leading-snug text-os-text">{card.title}</h3>
                    <div className="mt-2">
                      <ProjectChip card={card} />
                    </div>
                    <dl className="mt-2 space-y-1 text-[11.5px] text-os-muted">
                      {card.platform && (
                        <div>
                          <dt className="sr-only">Platform</dt>
                          <dd>{card.platform}</dd>
                        </div>
                      )}
                      {card.assignee && (
                        <div>
                          <dt className="sr-only">Assignee</dt>
                          <dd>{card.assignee}</dd>
                        </div>
                      )}
                      {card.publishDate && (
                        <div>
                          <dt className="sr-only">Post date</dt>
                          <dd>Post {card.publishDate.slice(0, 10)}</dd>
                        </div>
                      )}
                      {card.dueDate && (
                        <div>
                          <dt className="sr-only">Due date</dt>
                          <dd>Due {card.dueDate.slice(0, 10)}</dd>
                        </div>
                      )}
                    </dl>
                    {card.postLink && (
                      <a href={card.postLink} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[11.5px] text-os-accent hover:underline">
                        Post link
                      </a>
                    )}
                    {card.assetLink && (
                      <a href={card.assetLink} target="_blank" rel="noreferrer" className="mt-1 ml-2 inline-block text-[11.5px] text-os-accent hover:underline">
                        Asset link
                      </a>
                    )}
                    {card.notionUrl && (
                      <a
                        href={card.notionUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-block text-[11.5px] text-os-accent hover:underline"
                      >
                        Notion page
                      </a>
                    )}
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
