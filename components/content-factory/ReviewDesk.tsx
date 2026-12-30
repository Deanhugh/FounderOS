'use client';

import { useMemo, useState } from 'react';
import { SetupLink } from '@/components/SetupLink';
import { excerptNotes } from '@/lib/content-factory/lanes';
import { projectToken } from '@/lib/content-factory/projects';
import type { ContentCard, ContentFactoryBoard } from '@/lib/content-factory/types';

const SAMPLE_TIP = 'Writes are off in sample mode. Configure the Notion key and database ID to approve or send back.';

export function ReviewDesk({ initial }: { initial: ContentFactoryBoard }) {
  const [board, setBoard] = useState(initial);
  const [commentFor, setCommentFor] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const cards = useMemo(() => board.cards.filter((card) => card.stage === 'Howard approval'), [board.cards]);
  const locked = !board.canWrite;

  async function refresh() {
    const res = await fetch('/api/content-factory');
    const next = (await res.json()) as ContentFactoryBoard;
    if (next?.ok) setBoard(next);
  }

  async function run(card: ContentCard, action: 'approve' | 'send-back') {
    if (locked) return;
    if (action === 'send-back' && commentFor !== card.id) {
      setCommentFor(card.id);
      setComment('');
      return;
    }
    if (action === 'send-back' && !comment.trim()) {
      setMessage('Send back requires a comment.');
      return;
    }
    setBusyId(card.id);
    setMessage(null);
    try {
      const res = await fetch('/api/content-factory/review', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: card.id, action, comment: action === 'send-back' ? comment : undefined }),
      });
      const body = (await res.json()) as { ok: boolean; error?: string };
      if (!body.ok) {
        setMessage(body.error ?? 'Review write failed.');
        return;
      }
      setCommentFor(null);
      setComment('');
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      {board.banner && (
        <div role="status" className="mb-4 rounded-lg-t border border-os-warn/40 bg-os-surface2 px-3 py-2 text-[13px] font-medium text-os-warn">
          {board.banner}
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-[12.5px] text-os-muted">{cards.length} waiting on Howard</span>
        {locked && (
          <>
            <span className="rounded-full border border-os-border px-2 py-0.5 text-[11px] text-os-muted">Not configured</span>
            <SetupLink href={board.setupHref} hint="Set NOTION_API_KEY" />
          </>
        )}
      </div>
      {message && <p className="mb-3 text-[12.5px] text-os-warn">{message}</p>}
      {cards.length === 0 && <p className="text-[13px] text-os-muted">No cards are in Howard approval.</p>}
      <div className="grid gap-3">
        {cards.map((card) => {
          const token = projectToken(card.project);
          return (
            <article key={card.id} className="rounded-lg-t border border-os-border bg-os-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-medium text-os-text">{card.title}</h2>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-os-muted">
                    <span className="rounded-full border px-2 py-0.5" style={{ borderColor: `var(${token})`, color: `var(${token})` }}>
                      {card.project ?? 'Unassigned'}
                    </span>
                    {card.platform && <span>{card.platform}</span>}
                  </div>
                </div>
                {card.notionUrl && (
                  <a href={card.notionUrl} target="_blank" rel="noreferrer" className="text-[12.5px] text-os-accent hover:underline">
                    Notion page
                  </a>
                )}
              </div>
              <p className="mt-3 text-[13px] text-os-muted">{excerptNotes(card.notes) || 'No notes on this card.'}</p>
              {commentFor === card.id && (
                <label className="mt-3 block text-[12px] text-os-muted">
                  Send-back comment
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    className="mt-1 min-h-[72px] w-full rounded-lg-t border border-os-border bg-os-surface px-2 py-1 text-[13px] text-os-text outline-none"
                  />
                </label>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={locked || busyId === card.id}
                  title={locked ? SAMPLE_TIP : 'Set Stage to Published and mark Howard Approved'}
                  onClick={() => void run(card, 'approve')}
                  className="cf-btn"
                >
                  Approve
                </button>
                <button
                  type="button"
                  disabled={locked || busyId === card.id}
                  title={locked ? SAMPLE_TIP : 'Return to the previous working lane'}
                  onClick={() => void run(card, 'send-back')}
                  className="cf-btn"
                >
                  Send back
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
