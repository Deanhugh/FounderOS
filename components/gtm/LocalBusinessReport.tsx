'use client';

import { useState } from 'react';
import type { LocalBusiness } from '@/lib/gtm/schema';
import { Badge, BarRow } from '@/components/gtm/bits';

const TABS = [
  { id: 'contact', label: 'Contact' },
  { id: 'competition', label: 'Local Competition' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'ads', label: 'Ads Running' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export function LocalBusinessReport({ business }: { business: LocalBusiness }) {
  const [tab, setTab] = useState<TabId>('contact');
  return (
    <aside className="rounded-lg-t border border-os-border bg-os-bg p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-[15px] font-medium text-os-text">{business.name}</div>
          <div className="text-[12px] text-os-muted">
            {business.rating.toFixed(1)} ({business.reviewCount}) · {business.category} · {business.neighborhood} · {business.openStatus}
          </div>
        </div>
        <Badge tone="accent">
          {business.lookups} LOOKUPS · {business.sources} SOURCES
        </Badge>
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full border px-2 py-0.5 text-[11px] ${
              tab === t.id ? 'border-os-accent bg-os-accent/10 text-os-accent' : 'border-os-border bg-os-surface text-os-muted'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-3">
        {tab === 'contact' && <ContactTab business={business} />}
        {tab === 'competition' && <CompetitionTab business={business} />}
        {tab === 'reviews' && <ReviewsTab business={business} />}
        {tab === 'ads' && <AdsTab business={business} />}
      </div>
    </aside>
  );
}

function ContactTab({ business }: { business: LocalBusiness }) {
  return (
    <div>
      <p className="mb-2 text-[12px] text-os-muted">Each line names where it came from.</p>
      <ul className="grid gap-2 md:grid-cols-2">
        {business.contact.map((line) => (
          <li key={line.field} className="rounded-lg-t border border-os-border bg-os-surface px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] text-os-text">{line.field}</span>
              <span className="text-[10.5px] text-os-dim">{line.source}</span>
            </div>
            <div className={`mt-1 text-[12.5px] ${line.value ? 'text-os-text' : 'text-os-warn'}`}>{line.value ?? line.extra ?? 'None found'}</div>
            {line.value && line.extra && <div className="text-[11px] text-os-dim">{line.extra}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CompetitionTab({ business }: { business: LocalBusiness }) {
  const rivals = [...business.competition.competitors].sort((a, b) => a.distanceKm - b.distanceKm);
  return (
    <div className="grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)]">
      <div>
        <svg viewBox="0 0 200 200" className="h-[200px] w-full text-os-muted" role="img" aria-label="Competitor radar">
          {[30, 60, 90].map((r) => (
            <circle key={r} cx={100} cy={100} r={r} className="fill-none stroke-os-border" />
          ))}
          <circle cx={100} cy={100} r={4} className="fill-os-accent" />
          {rivals.map((c, i) => {
            const angle = (i / Math.max(rivals.length, 1)) * Math.PI * 2 - Math.PI / 2;
            const r = Math.min(90, (c.distanceKm / 3) * 90);
            const x = 100 + Math.cos(angle) * r;
            const y = 100 + Math.sin(angle) * r;
            return <circle key={c.name} cx={x} cy={y} r={4} className="fill-os-ok" />;
          })}
          <text x={100} y={18} textAnchor="middle" className="fill-os-dim text-[8px]">
            3 km
          </text>
          <text x={100} y={48} textAnchor="middle" className="fill-os-dim text-[8px]">
            2 km
          </text>
          <text x={100} y={78} textAnchor="middle" className="fill-os-dim text-[8px]">
            1 km
          </text>
        </svg>
        <p className="text-center text-[11px] text-os-dim">{business.competition.within3km} nearby listings within 3 km</p>
      </div>
      <div>
        <div className="mb-2 grid gap-2 sm:grid-cols-3">
          <div className="rounded-lg-t border border-os-border bg-os-surface px-2 py-2">
            <div className="text-[10px] uppercase tracking-[0.06em] text-os-dim">Within 1 km</div>
            <div className="text-[12.5px] text-os-text">{business.competition.rankTiers.within1km}</div>
          </div>
          <div className="rounded-lg-t border border-os-border bg-os-surface px-2 py-2">
            <div className="text-[10px] uppercase tracking-[0.06em] text-os-dim">1 to 2.4 km</div>
            <div className="text-[12.5px] text-os-text">{business.competition.rankTiers.from1to24}</div>
          </div>
          <div className="rounded-lg-t border border-os-border bg-os-surface px-2 py-2">
            <div className="text-[10px] uppercase tracking-[0.06em] text-os-dim">Beyond 2.4 km</div>
            <div className="text-[12.5px] text-os-text">{business.competition.rankTiers.beyond24}</div>
          </div>
        </div>
        <ul className="space-y-1">
          {rivals.map((c) => (
            <li key={c.name} className="rounded-md-t border border-os-hairline px-2 py-1.5 text-[12px] text-os-muted">
              <span className="text-os-text">{c.name}</span> · {c.rating.toFixed(1)} ({c.reviewCount}) · {c.distanceKm.toFixed(1)} km
              {c.rank != null ? ` · #${c.rank}` : ''}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ReviewsTab({ business }: { business: LocalBusiness }) {
  const dist = business.reviews.distribution;
  const max = Math.max(dist[5], dist[4], dist[3], dist[2], dist[1], 1);
  const topicMax = Math.max(...business.reviews.topics.map((t) => t.count), 1);
  const rate = Math.round(business.replyRate * 100);
  const circ = 2 * Math.PI * 28;
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="rounded-lg-t border border-os-border bg-os-surface p-3">
        <div className="font-mono text-[28px] text-os-text">{business.rating.toFixed(1)}</div>
        <div className="text-[12px] text-os-muted">{business.reviewCount} reviews on Google</div>
        {([5, 4, 3, 2, 1] as const).map((star) => (
          <BarRow key={star} label={`${star} star`} value={dist[star]} max={max} tone={star <= 2 ? 'warn' : 'accent'} />
        ))}
      </div>
      <div className="rounded-lg-t border border-os-border bg-os-surface p-3">
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 72 72" className="h-[72px] w-[72px]" aria-label={`Reply rate ${rate}%`}>
            <circle cx={36} cy={36} r={28} className="fill-none stroke-os-surface3" strokeWidth={8} />
            <circle
              cx={36}
              cy={36}
              r={28}
              className="fill-none stroke-os-accent"
              strokeWidth={8}
              strokeDasharray={`${(rate / 100) * circ} ${circ}`}
              strokeLinecap="round"
              transform="rotate(-90 36 36)"
            />
            <text x={36} y={40} textAnchor="middle" className="fill-os-text text-[12px]">
              {rate}%
            </text>
          </svg>
          <div>
            <div className="text-[13px] text-os-text">Reply rate</div>
            <div className="text-[12px] text-os-muted">
              {business.reviews.answered} of {business.reviewCount} answered
            </div>
            <div className="text-[11px] text-os-dim">usually within {business.reviews.avgReplyDays} days</div>
            <div className="text-[11px] text-os-dim">local average {Math.round(business.reviews.localAvgReplyRate * 100)}%</div>
          </div>
        </div>
        <h3 className="mb-2 mt-3 text-[11px] uppercase tracking-[0.08em] text-os-dim">What customers talk about</h3>
        {business.reviews.topics.map((t) => (
          <BarRow key={t.label} label={t.label} hint={`${t.count} reviews`} value={t.count} max={topicMax} tone={t.sentiment === 'negative' ? 'warn' : 'accent'} />
        ))}
      </div>
      <div className="lg:col-span-2">
        <h3 className="mb-2 text-[11px] uppercase tracking-[0.08em] text-os-dim">What it means</h3>
        <ul className="space-y-2">
          {business.reviews.insights.map((insight) => (
            <li key={insight.text} className="rounded-lg-t border border-os-border bg-os-surface px-3 py-2">
              <p className="text-[12.5px] text-os-text">{insight.text}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {insight.badges.map((b) => (
                  <Badge key={b.label} tone={b.tone}>
                    {b.label}
                  </Badge>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function AdsTab({ business }: { business: LocalBusiness }) {
  const maxAds = Math.max(...business.ads.competitorAdCounts.map((c) => c.count), 1);
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="rounded-lg-t border border-os-border bg-os-surface p-3">
        <div className="text-[11px] uppercase tracking-[0.08em] text-os-dim">{business.ads.platform ?? 'No live platform'}</div>
        <div className="mt-1 text-[14px] text-os-text">{business.ads.headline ?? 'No live ad headline'}</div>
        <div className="mt-2">
          {business.website ? (
            <span className="text-[12px] text-os-muted">{business.ads.destinationUrl ?? business.website}</span>
          ) : (
            <Badge tone="warn">NO WEBSITE</Badge>
          )}
        </div>
        <div className="mt-3 text-[12px] text-os-muted">{business.liveAds} live ads</div>
      </div>
      <div className="rounded-lg-t border border-os-border bg-os-surface p-3">
        <div className="text-[11px] uppercase tracking-[0.08em] text-os-dim">Advertising, months non-stop</div>
        <div className="font-mono text-[28px] text-os-text">{business.ads.monthsNonStop}</div>
        <div className="mt-2 flex items-end gap-1">
          {business.ads.monthly.map((m) => (
            <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
              <div className={`w-full rounded-sm-t ${m.active ? 'bg-os-accent' : 'bg-os-surface3'}`} style={{ height: m.active ? 48 : 12 }} />
              <span className="text-[10px] text-os-dim">{m.month}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="lg:col-span-2">
        <h3 className="mb-2 text-[11px] uppercase tracking-[0.08em] text-os-dim">Local competitor live ads</h3>
        {business.ads.competitorAdCounts.map((c) => (
          <BarRow key={c.name} label={c.name} value={c.count} max={maxAds} tone={c.self ? 'accent' : 'dim'} />
        ))}
      </div>
    </div>
  );
}
