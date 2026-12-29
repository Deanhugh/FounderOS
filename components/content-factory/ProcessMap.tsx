'use client';

import { useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import { MAP_CANVAS, PROCESS_MAP_EDGES, PROCESS_MAP_NODES, mapNodeById, type MapNode } from '@/lib/content-factory/map';

function nodeCenter(node: MapNode) {
  return { x: node.x + node.w / 2, y: node.y + node.h / 2 };
}

function kindClass(kind: MapNode['kind']): string {
  if (kind === 'gate') return 'border-os-warn bg-os-surface2';
  if (kind === 'bot') return 'border-os-border bg-os-surface3';
  if (kind === 'skill') return 'border-os-accent bg-os-surface';
  if (kind === 'subprocess') return 'border-os-border-strong bg-os-surface2';
  if (kind === 'orchestration') return 'border-os-accent bg-os-surface2';
  return 'border-os-border bg-os-surface';
}

export function ProcessMap() {
  const [scale, setScale] = useState(0.72);
  const [pan, setPan] = useState({ x: 24, y: 16 });
  const [selected, setSelected] = useState<string | null>('strategy');
  const drag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const node = selected ? mapNodeById(selected) : null;

  const edges = useMemo(
    () =>
      PROCESS_MAP_EDGES.map((edge) => {
        const from = mapNodeById(edge.from);
        const to = mapNodeById(edge.to);
        if (!from || !to) return null;
        const a = nodeCenter(from);
        const b = nodeCenter(to);
        return { ...edge, a, b };
      }).filter(Boolean) as Array<{ id: string; kind: string; a: { x: number; y: number }; b: { x: number; y: number } }>,
    [],
  );

  function onWheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault();
    const next = Math.min(1.8, Math.max(0.35, scale + (event.deltaY > 0 ? -0.06 : 0.06)));
    setScale(next);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('[data-map-node]')) return;
    drag.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    setPan({
      x: drag.current.panX + (event.clientX - drag.current.x),
      y: drag.current.panY + (event.clientY - drag.current.y),
    });
  }

  function onPointerUp() {
    drag.current = null;
  }

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div
        className="relative h-[640px] overflow-hidden rounded-lg-t border border-os-border bg-os-surface"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <div className="absolute left-3 top-3 z-10 flex gap-2">
          <button type="button" className="cf-btn" onClick={() => setScale((s) => Math.min(1.8, s + 0.1))}>
            Zoom in
          </button>
          <button type="button" className="cf-btn" onClick={() => setScale((s) => Math.max(0.35, s - 0.1))}>
            Zoom out
          </button>
          <span className="cf-btn font-mono text-os-muted">
            {Math.round(scale * 100)}%
          </span>
        </div>
        <div
          className="absolute origin-top-left"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`, width: MAP_CANVAS.width, height: MAP_CANVAS.height }}
        >
          <svg className="absolute inset-0" width={MAP_CANVAS.width} height={MAP_CANVAS.height} aria-hidden>
            {edges.map((edge) => (
              <line
                key={edge.id}
                x1={edge.a.x}
                y1={edge.a.y}
                x2={edge.b.x}
                y2={edge.b.y}
                stroke="var(--border-strong)"
                strokeWidth={edge.kind === 'loop' ? 1.5 : 1.25}
                strokeDasharray={edge.kind === 'loop' ? '5 4' : edge.kind === 'calls' ? '3 3' : undefined}
              />
            ))}
          </svg>
          {PROCESS_MAP_NODES.map((item) => (
            <button
              key={item.id}
              type="button"
              data-map-node=""
              onClick={() => setSelected(item.id)}
              className={`absolute rounded-lg-t border px-2 py-1.5 text-left ${kindClass(item.kind)} ${
                selected === item.id ? 'ring-1 ring-os-accent' : ''
              }`}
              style={{ left: item.x, top: item.y, width: item.w, height: item.h }}
            >
              <div className="text-[10px] uppercase tracking-[0.08em] text-os-dim">{item.kind}</div>
              <div className="truncate text-[13px] font-medium text-os-text">{item.label}</div>
              {item.owner && <div className="truncate text-[11px] text-os-muted">{item.owner}</div>}
              {item.bots && item.kind === 'stage' && (
                <div className="truncate text-[11px] text-os-dim">{item.bots.join(', ')}</div>
              )}
            </button>
          ))}
        </div>
        <p className="absolute bottom-3 left-3 text-[11px] text-os-dim">Scroll to zoom. Drag to move. Click a node for detail.</p>
      </div>

      <aside className="rounded-lg-t border border-os-border bg-os-surface p-4">
        {node ? (
          <>
            <p className="text-[11px] uppercase tracking-[0.08em] text-os-dim">{node.kind}</p>
            <h2 className="mt-1 text-[16px] font-medium text-os-text">{node.label}</h2>
            {node.owner && <p className="mt-1 text-[12.5px] text-os-muted">Owner: {node.owner}</p>}
            {node.bots && <p className="mt-1 text-[12.5px] text-os-muted">Bots: {node.bots.join(', ')}</p>}
            {node.skill && <p className="mt-1 font-mono text-[12px] text-os-accent">{node.skill}</p>}
            <p className="mt-3 text-[13px] leading-relaxed text-os-muted">{node.description}</p>
          </>
        ) : (
          <p className="text-[13px] text-os-muted">Click a node to read what it does.</p>
        )}
      </aside>
    </div>
  );
}
