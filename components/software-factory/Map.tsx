'use client';

import Link from 'next/link';
import { useCallback, useMemo, useRef, useState } from 'react';
import { PROCESS_MAP } from '@/lib/software-factory/map-config';
import type { MapNode } from '@/lib/software-factory/types';

function nodeCenter(node: MapNode): { x: number; y: number } {
  return { x: node.x + node.w / 2, y: node.y + node.h / 2 };
}

export function SoftwareFactoryMap() {
  const [scale, setScale] = useState(0.72);
  const [tx, setTx] = useState(24);
  const [ty, setTy] = useState(24);
  const [selected, setSelected] = useState<MapNode | null>(PROCESS_MAP.nodes[0] ?? null);
  const drag = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null);

  const nodesById = useMemo(() => new Map(PROCESS_MAP.nodes.map((n) => [n.id, n])), []);

  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    setScale((s) => Math.min(1.8, Math.max(0.35, s + (e.deltaY > 0 ? -0.06 : 0.06))));
  }, []);

  return (
    <div className="flex min-h-[640px] flex-col gap-3 lg:flex-row">
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Link href="/software-factory" className="text-[12px] text-os-accent hover:underline">
            Lane board
          </Link>
          <button type="button" className="text-[12px] text-os-muted hover:text-os-text" onClick={() => setScale((s) => Math.min(1.8, s + 0.1))}>
            Zoom in
          </button>
          <button type="button" className="text-[12px] text-os-muted hover:text-os-text" onClick={() => setScale((s) => Math.max(0.35, s - 0.1))}>
            Zoom out
          </button>
          <button
            type="button"
            className="text-[12px] text-os-muted hover:text-os-text"
            onClick={() => {
              setScale(0.72);
              setTx(24);
              setTy(24);
            }}
          >
            Reset view
          </button>
          <span className="text-[12px] text-os-dim">Scroll to zoom, drag to move, click a node</span>
        </div>
        <div
          className="relative h-[640px] overflow-hidden rounded-lg-t border border-os-border bg-os-surface"
          onWheel={onWheel}
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('[data-map-node]')) return;
            drag.current = { x: e.clientX, y: e.clientY, tx, ty };
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            setTx(drag.current.tx + (e.clientX - drag.current.x));
            setTy(drag.current.ty + (e.clientY - drag.current.y));
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
        >
          <div
            className="absolute left-0 top-0 origin-top-left"
            style={{ transform: `translate(${tx}px, ${ty}px) scale(${scale})`, width: PROCESS_MAP.width, height: PROCESS_MAP.height }}
          >
            <svg className="absolute inset-0" width={PROCESS_MAP.width} height={PROCESS_MAP.height} aria-hidden>
              {PROCESS_MAP.edges.map((edge) => {
                const from = nodesById.get(edge.from);
                const to = nodesById.get(edge.to);
                if (!from || !to) return null;
                const a = nodeCenter(from);
                const b = nodeCenter(to);
                return (
                  <g key={`${edge.from}-${edge.to}`}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="currentColor"
                      className="text-os-border"
                      strokeWidth={1.5}
                      strokeDasharray={edge.dashed ? '5 4' : undefined}
                    />
                    {edge.label && (
                      <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 6} className="fill-os-dim" fontSize={11} textAnchor="middle">
                        {edge.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            {PROCESS_MAP.nodes.map((node) => {
              const gate = node.kind === 'gate';
              const active = selected?.id === node.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  data-map-node=""
                  onClick={() => setSelected(node)}
                  className={`absolute rounded-lg-t border bg-os-surface px-2 py-1 text-left ${
                    gate ? 'border-os-accent' : 'border-os-border'
                  } ${active ? 'border-os-accent' : ''}`}
                  style={{ left: node.x, top: node.y, width: node.w, height: node.h }}
                >
                  <div className="text-[12.5px] font-medium text-os-text">{node.label}</div>
                  <div className="text-[11px] text-os-dim">{node.owner}</div>
                  {gate && <div className="text-[11px] text-os-accent">Howard gate</div>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <aside className="w-full shrink-0 rounded-lg-t border border-os-border bg-os-surface p-4 lg:w-[300px]">
        {selected ? (
          <>
            <p className="text-[11px] uppercase tracking-[0.08em] text-os-dim">{selected.kind}</p>
            <h2 className="mt-1 text-[16px] font-medium text-os-text">{selected.label}</h2>
            <p className="mt-2 text-[13px] text-os-muted">{selected.detail}</p>
            <p className="mt-3 text-[12px] text-os-text">Owner: {selected.owner}</p>
            <p className="mt-1 text-[12px] text-os-muted">Bots: {selected.bots.join(', ') || 'None'}</p>
          </>
        ) : (
          <p className="text-[13px] text-os-muted">Click a node to read its owner and rules.</p>
        )}
      </aside>
    </div>
  );
}
