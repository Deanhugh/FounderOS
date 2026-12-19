'use client';

import { useMemo, useRef, useState } from 'react';
import { Globe, Mail, Megaphone, Phone, Star } from 'lucide-react';
import type { LocalBusiness } from '@/lib/gtm/schema';
import { boundsFor, filterSummary, isOpportunity, projectPoint } from '@/lib/gtm/local-business';
import { Badge } from '@/components/gtm/bits';

const W = 720;
const H = 460;

export function LocalBusinessMap({
  businesses,
  selectedId,
  onSelect,
}: {
  businesses: LocalBusiness[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const summary = filterSummary(businesses);
  const bounds = useMemo(() => boundsFor(businesses), [businesses]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  return (
    <div className="grid gap-3 lg:grid-cols-[280px_minmax(0,1fr)]">
      <section className="rounded-lg-t border border-os-border bg-os-surface p-3">
        <div className="font-mono text-[32px] leading-none text-os-text">{summary.count}</div>
        <div className="mt-1 text-[13px] text-os-muted">businesses</div>
        <p className="mt-2 text-[12px] text-os-dim">
          {summary.withPhone} with phone · {summary.withWebsite} with website · {summary.withAds} running ads
        </p>
        <ul className="mt-3 max-h-[520px] space-y-1 overflow-auto">
          {businesses.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => onSelect(b.id)}
                className={`w-full rounded-md-t border px-2 py-2 text-left ${
                  selectedId === b.id ? 'border-os-accent bg-os-accent/10' : 'border-transparent hover:bg-os-surface2'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-medium text-os-text">{b.name}</div>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-os-muted">
                      <Star className="h-3 w-3 text-os-warn" aria-hidden />
                      <span className="font-mono">{b.rating.toFixed(1)}</span>
                      <span>({b.reviewCount})</span>
                      <span>· {b.neighborhood}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1 text-os-dim">
                    {b.phone && <Phone className="h-3 w-3" aria-label="Phone" />}
                    {b.website && <Globe className="h-3 w-3" aria-label="Website" />}
                    {b.email && <Mail className="h-3 w-3" aria-label="Email" />}
                    {b.liveAds > 0 && <Megaphone className="h-3 w-3" aria-label="Live ads" />}
                  </div>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {!b.website && <Badge tone="warn">No website</Badge>}
                  {b.liveAds > 0 && <Badge tone="accent">Live ads</Badge>}
                  {b.rating >= 4.5 && <Badge tone="ok">High rating</Badge>}
                  {b.closed && <Badge>Closed</Badge>}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg-t border border-os-border bg-os-surface p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-medium text-os-text">Greater Toronto Area plot</h2>
          <div className="flex gap-1">
            <button type="button" className="rounded-md-t border border-os-border px-2 py-0.5 text-[11px] text-os-muted" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
              Zoom in
            </button>
            <button type="button" className="rounded-md-t border border-os-border px-2 py-0.5 text-[11px] text-os-muted" onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))}>
              Zoom out
            </button>
            <button
              type="button"
              className="rounded-md-t border border-os-border px-2 py-0.5 text-[11px] text-os-muted"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
            >
              Reset
            </button>
          </div>
        </div>
        <p className="mb-2 text-[11.5px] text-os-dim">Pins use listing coordinates. Green marks an open shop with no website or a 4.5+ rating. Drag to pan.</p>
        <div className="overflow-hidden rounded-lg-t border border-os-hairline bg-os-bg">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-[460px] w-full cursor-grab text-os-muted"
            role="img"
            aria-label="Local business map"
            onWheel={(e) => {
              e.preventDefault();
              setZoom((z) => Math.min(3, Math.max(0.75, z + (e.deltaY > 0 ? -0.1 : 0.1))));
            }}
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
              (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              setPan({ x: drag.current.panX + (e.clientX - drag.current.x), y: drag.current.panY + (e.clientY - drag.current.y) });
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
          >
            <rect width={W} height={H} className="fill-os-bg" />
            {[0.2, 0.4, 0.6, 0.8].map((t) => (
              <g key={t}>
                <line x1={W * t} y1={0} x2={W * t} y2={H} className="stroke-os-hairline" />
                <line x1={0} y1={H * t} x2={W} y2={H * t} className="stroke-os-hairline" />
              </g>
            ))}
            <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
              {businesses.map((b) => {
                const { x, y } = projectPoint(b.lat, b.lng, bounds, W, H);
                const selected = selectedId === b.id;
                const opportunity = isOpportunity(b);
                return (
                  <g key={b.id} transform={`translate(${x} ${y})`} className="cursor-pointer" onClick={() => onSelect(b.id)}>
                    <circle r={selected ? 9 : 6} className={opportunity ? 'fill-os-ok' : 'fill-os-dim'} opacity={b.closed ? 0.45 : 1} />
                    {selected && <circle r={14} className="fill-none stroke-os-accent" strokeWidth={1.5} />}
                    <title>{`${b.name} · ${b.neighborhood}`}</title>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-os-dim">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-os-ok" /> Opportunity
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-os-dim" /> Other listing
          </span>
        </div>
      </section>
    </div>
  );
}
