'use client';

import type { LocalBusiness } from '@/lib/gtm/schema';
import { Badge } from '@/components/gtm/bits';

const NODES: { key: string; label: string; source: string; x: number; y: number }[] = [
  { key: 'phone', label: 'Phone', source: 'Google Maps', x: 8, y: 12 },
  { key: 'email', label: 'Email', source: 'Facebook / Website', x: 8, y: 38 },
  { key: 'address', label: 'Address', source: 'Google Maps', x: 8, y: 64 },
  { key: 'hours', label: 'Hours', source: 'Google Maps', x: 28, y: 86 },
  { key: 'reviews', label: 'Reviews', source: 'Google Maps', x: 52, y: 86 },
  { key: 'website', label: 'Website', source: 'Web search', x: 74, y: 64 },
  { key: 'instagram', label: 'Instagram', source: 'Instagram', x: 74, y: 38 },
  { key: 'facebook', label: 'Facebook', source: 'Facebook', x: 74, y: 12 },
  { key: 'youtube', label: 'YouTube', source: 'YouTube', x: 52, y: 4 },
  { key: 'ads', label: 'Live Ads', source: 'Google · Meta', x: 28, y: 4 },
];

function nodeValue(b: LocalBusiness, key: string): { value: string; extra?: string; missing?: boolean } {
  switch (key) {
    case 'phone':
      return { value: b.phone ?? 'None found', missing: !b.phone };
    case 'email':
      return { value: b.email ?? 'None found', extra: b.emailSource ?? undefined, missing: !b.email };
    case 'address':
      return { value: b.address };
    case 'hours':
      return { value: b.hours ?? 'Unknown', missing: !b.hours };
    case 'reviews':
      return { value: `${b.rating.toFixed(1)} (${b.reviewCount})` };
    case 'website':
      return { value: b.website ?? 'None found', missing: !b.website };
    case 'instagram':
      return { value: b.instagram?.handle ?? 'None found', extra: b.instagram?.followers != null ? `${b.instagram.followers} followers` : undefined, missing: !b.instagram };
    case 'facebook':
      return { value: b.facebook?.handle ?? 'None found', extra: b.facebook?.likes != null ? `${b.facebook.likes} likes` : undefined, missing: !b.facebook };
    case 'youtube':
      return { value: b.youtube?.handle ?? 'None found', extra: b.youtube?.subscribers != null ? `${b.youtube.subscribers} subscribers` : undefined, missing: !b.youtube };
    case 'ads':
      return { value: b.liveAds > 0 ? `${b.liveAds} live ads` : 'None found', missing: b.liveAds < 1 };
    default:
      return { value: '—' };
  }
}

function SourceCard({
  business,
  node,
  className,
  style,
}: {
  business: LocalBusiness;
  node: (typeof NODES)[number];
  className?: string;
  style?: { left: string; top: string };
}) {
  const cell = nodeValue(business, node.key);
  return (
    <div
      className={`rounded-lg-t border p-2 ${cell.missing ? 'border-os-warn/40 bg-os-surface' : 'border-os-border bg-os-surface'} ${className ?? ''}`}
      style={style}
    >
      <div className="text-[10px] uppercase tracking-[0.08em] text-os-dim">{node.label}</div>
      <div className="text-[10.5px] text-os-muted">{node.source}</div>
      <div className={`mt-1 truncate text-[12px] ${cell.missing ? 'text-os-warn' : 'text-os-text'}`}>{cell.value}</div>
      {cell.extra && <div className="text-[11px] text-os-dim">{cell.extra}</div>}
    </div>
  );
}

function BusinessHubCard({ business, className }: { business: LocalBusiness; className?: string }) {
  return (
    <div className={`rounded-lg-t border border-os-accent bg-os-surface p-3 text-center ${className ?? ''}`}>
      <div className="text-[14px] font-medium text-os-text">{business.name}</div>
      <div className="mt-1 text-[12px] text-os-muted">
        {business.rating.toFixed(1)} ({business.reviewCount}) · {business.category}
      </div>
      <div className="text-[11px] text-os-dim">
        {business.neighborhood} · {business.openStatus}
      </div>
    </div>
  );
}

export function LocalBusinessMindMap({ business }: { business: LocalBusiness | null }) {
  if (!business) {
    return <p className="text-[12.5px] text-os-dim">Select a business to open the multi-source hub.</p>;
  }

  return (
    <section className="rounded-lg-t border border-os-border bg-os-surface p-3">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-medium text-os-text">Every source asked at once</h2>
        <Badge tone="accent">
          {business.lookups} LOOKUPS · {business.sources} SOURCES
        </Badge>
      </div>
      <div className="space-y-2 md:hidden">
        <BusinessHubCard business={business} />
        <div className="grid gap-2 sm:grid-cols-2">
          {NODES.map((n) => (
            <SourceCard key={n.key} business={business} node={n} />
          ))}
        </div>
      </div>
      <div className="relative hidden min-h-[520px] overflow-hidden rounded-lg-t border border-os-hairline bg-os-bg md:block">
        <svg className="pointer-events-none absolute inset-0 h-full w-full text-os-border" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {NODES.map((n) => (
            <line key={n.key} x1={50} y1={48} x2={n.x + 10} y2={n.y + 6} className="stroke-os-border" strokeWidth={0.3} />
          ))}
        </svg>
        <BusinessHubCard business={business} className="absolute left-1/2 top-[42%] z-10 w-[220px] -translate-x-1/2" />
        {NODES.map((n) => (
          <SourceCard
            key={n.key}
            business={business}
            node={n}
            className="absolute z-10 w-[168px]"
            style={{ left: `${n.x}%`, top: `${n.y}%` }}
          />
        ))}
      </div>
    </section>
  );
}
