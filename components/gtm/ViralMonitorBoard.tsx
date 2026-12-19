'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { GtmBoardPayload, ViralMonitorRun, ViralPost } from '@/lib/gtm/schema';
import { Badge, BarRow, PipelineList, RunSelect, SampleBanner, SpendHoldNote, SpendPair, initials } from '@/components/gtm/bits';

export function ViralMonitorBoard({ initial }: { initial: GtmBoardPayload<ViralMonitorRun> }) {
  const router = useRouter();
  const run = initial.run;
  const [url, setUrl] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const organic = useMemo(() => run.posts.filter((p) => p.category === 'organic'), [run.posts]);
  const paid = useMemo(() => run.posts.filter((p) => p.category === 'paid'), [run.posts]);
  const maxCat = Math.max(run.summary.organic, run.summary.paid, run.summary.irrelevant, 1);

  function analyse() {
    const trimmed = url.trim();
    if (!trimmed) {
      setNotice('Paste an X post link first. Live scoring stays paused either way.');
      return;
    }
    setNotice(
      'Live Treg and Jev scoring is paused while the spend hold is active. No paid call was made. Vault-backed runs populate this board when JSON files land in gtm-runs/viral-monitor/. Until then the labelled sample stays on screen.',
    );
  }

  return (
    <div>
      {initial.banner && <SampleBanner text={initial.banner} />}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12.5px] text-os-muted">Viral X posts and comments, classified by Jev. Run {run.ranAt}.</p>
        <RunSelect
          runs={initial.runs}
          value={run.id}
          onChange={(id) => router.push(`/viral-monitor?run=${encodeURIComponent(id)}`)}
        />
      </div>
      <form
        className="mb-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          analyse();
        }}
      >
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Paste a post link, e.g. https://x.com/handle/status/…"
          className="min-w-[240px] flex-1 rounded-md-t border border-os-border bg-os-surface px-3 py-2 text-[13px] text-os-text outline-none placeholder:text-os-dim"
        />
        <button type="submit" className="rounded-md-t bg-os-accent px-3 py-2 text-[13px] font-medium text-os-ink">
          Analyse post
        </button>
      </form>
      {notice && (
        <div role="status" className="mb-3 rounded-lg-t border border-os-warn/40 bg-os-surface2 px-3 py-2 text-[12.5px] text-os-warn">
          {notice}
        </div>
      )}
      <SpendHoldNote>
        Live Treg spend is on hold. Submitting a URL does not score the post. Saved vault runs still render here.
      </SpendHoldNote>

      <div className="grid gap-3 xl:grid-cols-[260px_minmax(0,1fr)_minmax(0,1fr)]">
        <section className="rounded-lg-t border border-os-border bg-os-surface p-3">
          <h2 className="text-[15px] font-medium text-os-text">Analysed {run.summary.postsAnalyzed} viral posts from the 24 hrs before the run</h2>
          <SpendPair jev={run.spend.jevUsd} treg={run.spend.tregUsd} />
          <BarRow label="Organic launch" hint="earned reach, worth studying" value={run.summary.organic} max={maxCat} />
          <BarRow label="Paid launch" hint="views bought, engagement thin" value={run.summary.paid} max={maxCat} tone="warn" />
          <BarRow label="Irrelevant" hint="other launches, not launches" value={run.summary.irrelevant} max={maxCat} tone="dim" />
          <h3 className="mb-2 mt-4 text-[11px] uppercase tracking-[0.08em] text-os-dim">Pipeline</h3>
          <PipelineList steps={run.pipeline} />
          <h3 className="mb-2 mt-4 text-[11px] uppercase tracking-[0.08em] text-os-dim">Search phrases</h3>
          <ul className="space-y-1 text-[12px] text-os-muted">
            {run.searchPhrases.map((p) => (
              <li key={p.phrase} className="flex justify-between gap-2">
                <span>{p.phrase}</span>
                <span className="font-mono text-os-dim">
                  {p.hits} in top {p.inTop}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <PostColumn title="Organic launch" caption="earned reach, worth studying" count={run.summary.organic} posts={organic} kind="organic" />
        <PostColumn title="Paid launch" caption="views bought, engagement thin" count={run.summary.paid} posts={paid} kind="paid" />
      </div>
    </div>
  );
}

function PostColumn({
  title,
  caption,
  count,
  posts,
  kind,
}: {
  title: string;
  caption: string;
  count: number;
  posts: ViralPost[];
  kind: 'organic' | 'paid';
}) {
  return (
    <section className="rounded-lg-t border border-os-border bg-os-surface p-3">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className={`text-[15px] font-medium ${kind === 'organic' ? 'text-os-ok' : 'text-os-warn'}`}>{title}</h2>
          <p className="text-[12px] text-os-dim">{caption}</p>
        </div>
        <span className="font-mono text-[18px] text-os-text">{count}</span>
      </div>
      <div className="space-y-3">
        {posts.map((post) => (
          <article key={post.id} className="rounded-lg-t border border-os-border bg-os-bg p-3">
            <div className="flex gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-os-surface3 text-[11px]">{initials(post.author)}</div>
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-os-text">
                  {post.author} {post.verified ? '· verified' : ''}
                </div>
                <div className="truncate text-[11.5px] text-os-muted">
                  {post.handle} · {post.followers.toLocaleString('en-US')} followers
                </div>
              </div>
            </div>
            <p className="mt-2 text-[12.5px] leading-5 text-os-muted">{post.text}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {kind === 'organic' ? (
                <Badge tone="ok">organic {post.organic.toFixed(2)}</Badge>
              ) : (
                <Badge tone="warn">paid reach {post.paidReach.toFixed(2)}</Badge>
              )}
              <Badge>authenticity {post.authenticity.toFixed(1)} / 5</Badge>
            </div>
            <dl className="mt-2 grid grid-cols-5 gap-1 text-center text-[10.5px] text-os-dim">
              {(
                [
                  ['likes', post.engagement.likes, post.ratios.likes],
                  ['replies', post.engagement.replies, post.ratios.replies],
                  ['reposts', post.engagement.reposts, post.ratios.reposts],
                  ['bookmarks', post.engagement.bookmarks, post.ratios.bookmarks],
                  ['quotes', post.engagement.quotes, post.ratios.quotes],
                ] as const
              ).map(([label, n, ratio]) => (
                <div key={label}>
                  <div className="font-mono text-[12px] text-os-text">{n.toLocaleString('en-US')}</div>
                  <div>{label}</div>
                  <div className="font-mono text-os-ok">{(ratio * 100).toFixed(2)}%</div>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}
