/**
 * Boards agent operations. The agent never edits the scene directly: it returns
 * a list of small operations, the client validates them against the live scene
 * (validateOps) and turns them into one new element list (applyOps), which the
 * canvas applies as a single undoable step. Pure and client-safe, so the same
 * checks run in tests without a browser.
 */
import { z } from 'zod';
import type { BoardElement } from '@/lib/boards/format';

/** Excalidraw element colours are scene data, not UI colours, so they live here. */
export const BOARD_COLORS = {
  ink: '#1e1e1e',
  muted: '#495057',
  transparent: 'transparent',
  yellow: '#ffec99',
  blue: '#a5d8ff',
  green: '#b2f2bb',
  pink: '#ffc9c9',
  violet: '#d0bfff',
  gray: '#e9ecef',
  highlight: '#fff3bf',
} as const;

export type StickyColor = 'yellow' | 'blue' | 'green' | 'pink' | 'violet' | 'gray';
const STICKY = z.enum(['yellow', 'blue', 'green', 'pink', 'violet', 'gray']);

/** Nunito: Excalidraw's clean sans (it has no Inter). 6 in Excalidraw 0.18 FONT_FAMILY. */
export const BOARD_FONT_FAMILY = 6;

export const MAX_OPS = 150;
const LIMIT = 200_000;
const coord = z.number().finite().min(-LIMIT).max(LIMIT);
const size = z.number().finite().min(1).max(20_000);
const text = z.string().min(1).max(4_000);
/** A name the agent gives a new element, so later operations can point at it. */
const ref = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
/** An existing element id or a ref made earlier in the same list. */
const target = z.string().min(1).max(80);

export const BoardOpSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('add_text'), ref: ref.optional(), text, x: coord, y: coord, fontSize: z.number().min(8).max(160).optional(), highlight: z.boolean().optional(), frame: target.optional() }),
  z.object({ op: z.literal('add_sticky'), ref: ref.optional(), text, x: coord, y: coord, width: size.optional(), height: size.optional(), color: STICKY.optional(), frame: target.optional() }),
  z.object({ op: z.literal('add_rect'), ref: ref.optional(), x: coord, y: coord, width: size, height: size, label: z.string().max(4_000).optional(), color: STICKY.optional(), frame: target.optional() }),
  z.object({ op: z.literal('add_frame'), ref: ref.optional(), name: z.string().min(1).max(200), x: coord, y: coord, width: size, height: size }),
  z.object({ op: z.literal('add_arrow'), ref: ref.optional(), from: target.optional(), to: target.optional(), x: coord.optional(), y: coord.optional(), endX: coord.optional(), endY: coord.optional(), label: z.string().max(200).optional() }),
  z.object({ op: z.literal('move'), id: target, x: coord.optional(), y: coord.optional(), dx: coord.optional(), dy: coord.optional() }),
  z.object({ op: z.literal('update_text'), id: target, text }),
  z.object({ op: z.literal('delete'), id: target }),
]);

export type BoardOp = z.infer<typeof BoardOpSchema>;
export type RejectedOp = { index: number; reason: string };

function live(elements: readonly BoardElement[]): Map<string, BoardElement> {
  const m = new Map<string, BoardElement>();
  for (const el of elements) if (!el.isDeleted) m.set(el.id, el);
  return m;
}

/** The text element bound inside a container, if any. */
function boundTextOf(id: string, byId: Map<string, BoardElement>): BoardElement | undefined {
  for (const el of byId.values()) if (el.type === 'text' && el.containerId === id) return el;
  return undefined;
}

/**
 * Check a raw list (from the model) against the current scene. Unknown ops,
 * bad numbers, ids that are not on the board, refs used before they exist and
 * duplicate refs are rejected one by one; the rest still apply.
 */
export function validateOps(raw: unknown, elements: readonly BoardElement[]): { ops: BoardOp[]; rejected: RejectedOp[] } {
  const ops: BoardOp[] = [];
  const rejected: RejectedOp[] = [];
  if (!Array.isArray(raw)) return { ops, rejected: [{ index: -1, reason: 'Operations must be a list.' }] };
  const byId = live(elements);
  const refs = new Map<string, string>(); // ref -> op kind
  const deleted = new Set<string>();
  raw.forEach((item, index) => {
    if (index >= MAX_OPS) {
      rejected.push({ index, reason: 'Over the ' + MAX_OPS + '-operation limit.' });
      return;
    }
    const parsed = BoardOpSchema.safeParse(item);
    if (!parsed.success) {
      const opName = item && typeof item === 'object' && typeof (item as { op?: unknown }).op === 'string' ? (item as { op: string }).op : 'unknown';
      rejected.push({ index, reason: 'Invalid ' + opName + ' operation.' });
      return;
    }
    const op = parsed.data;
    const exists = (id: string) => (byId.has(id) || refs.has(id)) && !deleted.has(id);
    const fail = (reason: string) => rejected.push({ index, reason });

    if ('ref' in op && op.ref) {
      if (refs.has(op.ref) || byId.has(op.ref)) return void fail('The ref ' + op.ref + ' is already used.');
    }
    if ('frame' in op && op.frame) {
      const isFrame = byId.get(op.frame)?.type === 'frame' || refs.get(op.frame) === 'add_frame';
      if (!isFrame || deleted.has(op.frame)) return void fail('Frame ' + op.frame + ' is not on the board.');
    }
    switch (op.op) {
      case 'add_arrow': {
        const hasEnds = op.from !== undefined && op.to !== undefined;
        const hasPoints = op.x !== undefined && op.y !== undefined && op.endX !== undefined && op.endY !== undefined;
        if (!hasEnds && !hasPoints) return void fail('An arrow needs from and to, or x, y, endX and endY.');
        if (hasEnds && (!exists(op.from!) || !exists(op.to!))) return void fail('An arrow end is not on the board.');
        if (hasEnds && op.from === op.to) return void fail('An arrow cannot point at itself.');
        break;
      }
      case 'move':
        if (!exists(op.id)) return void fail('Element ' + op.id + ' is not on the board.');
        if (op.x === undefined && op.y === undefined && op.dx === undefined && op.dy === undefined) return void fail('A move needs x, y, dx or dy.');
        break;
      case 'update_text': {
        if (!exists(op.id)) return void fail('Element ' + op.id + ' is not on the board.');
        const el = byId.get(op.id);
        if (el && el.type !== 'text' && !boundTextOf(op.id, byId) && el.type !== 'frame') return void fail('Element ' + op.id + ' has no text.');
        break;
      }
      case 'delete':
        if (!exists(op.id)) return void fail('Element ' + op.id + ' is not on the board.');
        deleted.add(op.id);
        break;
      default:
        break;
    }
    if ('ref' in op && op.ref) refs.set(op.ref, op.op);
    ops.push(op);
  });
  return { ops, rejected };
}

// ---------------------------------------------------------------- building

type IdMaker = () => string;

/** Random element id in Excalidraw's alphabet. */
export function makeId(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 20; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return s;
}

function seed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

function base(id: string, type: string, x: number, y: number, width: number, height: number, now: number): BoardElement {
  return {
    id,
    type,
    x,
    y,
    width,
    height,
    angle: 0,
    strokeColor: BOARD_COLORS.ink,
    backgroundColor: BOARD_COLORS.transparent,
    fillStyle: 'solid',
    strokeWidth: 1,
    strokeStyle: 'solid',
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: seed(),
    version: 1,
    versionNonce: seed(),
    isDeleted: false,
    boundElements: null,
    updated: now,
    link: null,
    locked: false,
  };
}

/** Rough text box size before the canvas measures it (restoreElements refreshes it). */
function estimateText(t: string, fontSize: number): { width: number; height: number } {
  const lines = t.split('\n');
  const longest = Math.max(1, ...lines.map((l) => l.length));
  return { width: Math.ceil(longest * fontSize * 0.55), height: Math.ceil(lines.length * fontSize * 1.25) };
}

function textEl(id: string, t: string, x: number, y: number, fontSize: number, now: number, containerId: string | null): BoardElement {
  const dims = estimateText(t, fontSize);
  return {
    ...base(id, 'text', x, y, dims.width, dims.height, now),
    text: t,
    originalText: t,
    fontSize,
    fontFamily: BOARD_FONT_FAMILY,
    textAlign: containerId ? 'center' : 'left',
    verticalAlign: containerId ? 'middle' : 'top',
    containerId,
    autoResize: true,
    lineHeight: 1.25,
  };
}

/** A filled rectangle with an optional label bound inside it. */
function boxWithLabel(id: string, x: number, y: number, w: number, h: number, fill: string, label: string | undefined, fontSize: number, now: number, makeIdFn: IdMaker): BoardElement[] {
  const rect: BoardElement = { ...base(id, 'rectangle', x, y, w, h, now), backgroundColor: fill, roundness: { type: 3 } };
  if (!label || !label.trim()) return [rect];
  const tid = makeIdFn();
  rect.boundElements = [{ type: 'text', id: tid }];
  const t = textEl(tid, label, x + 8, y + 8, fontSize, now, id);
  return [rect, t];
}

function centerOf(el: BoardElement): { x: number; y: number } {
  return { x: el.x + (el.width ?? 0) / 2, y: el.y + (el.height ?? 0) / 2 };
}

/** Where an arrow between two boxes starts and ends: the facing edge midpoints. */
export function arrowPoints(a: BoardElement, b: BoardElement): { x: number; y: number; endX: number; endY: number } {
  const ca = centerOf(a);
  const cb = centerOf(b);
  const dx = cb.x - ca.x;
  const dy = cb.y - ca.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    const sx = dx >= 0 ? a.x + (a.width ?? 0) : a.x;
    const ex = dx >= 0 ? b.x : b.x + (b.width ?? 0);
    return { x: sx, y: ca.y, endX: ex, endY: cb.y };
  }
  const sy = dy >= 0 ? a.y + (a.height ?? 0) : a.y;
  const ey = dy >= 0 ? b.y : b.y + (b.height ?? 0);
  return { x: ca.x, y: sy, endX: cb.x, endY: ey };
}

function bump(el: BoardElement, now: number, patch: Partial<BoardElement>): BoardElement {
  return { ...el, ...patch, version: (typeof el.version === 'number' ? el.version : 1) + 1, versionNonce: seed(), updated: now };
}

export type ApplyResult = { elements: BoardElement[]; created: string[]; changed: string[] };

/**
 * Apply already-validated operations. Returns a fresh element list: new
 * elements are appended, changed ones are copies with a bumped version, and a
 * delete marks the element (and its bound label) deleted, as Excalidraw does.
 * Moving a container moves its label; moving a frame moves what is inside it.
 */
export function applyOps(current: readonly BoardElement[], ops: readonly BoardOp[], opts: { now?: number; makeId?: IdMaker } = {}): ApplyResult {
  const now = opts.now ?? Date.now();
  const mk = opts.makeId ?? makeId;
  const list: BoardElement[] = current.map((e) => e);
  const index = new Map<string, number>();
  list.forEach((e, i) => index.set(e.id, i));
  const refToId = new Map<string, string>();
  const created: string[] = [];
  const changed = new Set<string>();

  const resolve = (idOrRef: string): string => refToId.get(idOrRef) ?? idOrRef;
  const get = (id: string): BoardElement | undefined => {
    const i = index.get(id);
    return i === undefined ? undefined : list[i];
  };
  const put = (el: BoardElement) => {
    const i = index.get(el.id);
    if (i === undefined) {
      index.set(el.id, list.length);
      list.push(el);
    } else list[i] = el;
  };
  const add = (els: BoardElement[], frame?: string) => {
    const frameId = frame ? resolve(frame) : null;
    for (const el of els) {
      if (frameId) el.frameId = frameId;
      put(el);
      created.push(el.id);
    }
  };
  const update = (id: string, patch: Partial<BoardElement>) => {
    const el = get(id);
    if (!el) return;
    put(bump(el, now, patch));
    if (!created.includes(id)) changed.add(id);
  };
  const children = (id: string): BoardElement[] => list.filter((e) => !e.isDeleted && (e.containerId === id || e.frameId === id));

  for (const op of ops) {
    switch (op.op) {
      case 'add_text': {
        const id = mk();
        if (op.ref) refToId.set(op.ref, id);
        const fontSize = op.fontSize ?? (op.highlight ? 28 : 20);
        if (op.highlight) {
          const d = estimateText(op.text, fontSize);
          add(boxWithLabel(id, op.x, op.y, d.width + 32, d.height + 20, BOARD_COLORS.highlight, op.text, fontSize, now, mk), op.frame);
        } else add([textEl(id, op.text, op.x, op.y, fontSize, now, null)], op.frame);
        break;
      }
      case 'add_sticky': {
        const id = mk();
        if (op.ref) refToId.set(op.ref, id);
        const fill = BOARD_COLORS[op.color ?? 'yellow'];
        add(boxWithLabel(id, op.x, op.y, op.width ?? 220, op.height ?? 140, fill, op.text, 18, now, mk), op.frame);
        break;
      }
      case 'add_rect': {
        const id = mk();
        if (op.ref) refToId.set(op.ref, id);
        const fill = op.color ? BOARD_COLORS[op.color] : BOARD_COLORS.transparent;
        add(boxWithLabel(id, op.x, op.y, op.width, op.height, fill, op.label, 18, now, mk), op.frame);
        break;
      }
      case 'add_frame': {
        const id = mk();
        if (op.ref) refToId.set(op.ref, id);
        add([{ ...base(id, 'frame', op.x, op.y, op.width, op.height, now), name: op.name }]);
        break;
      }
      case 'add_arrow': {
        const id = mk();
        if (op.ref) refToId.set(op.ref, id);
        let pts = { x: op.x ?? 0, y: op.y ?? 0, endX: op.endX ?? 0, endY: op.endY ?? 0 };
        if (op.from && op.to) {
          const a = get(resolve(op.from));
          const b = get(resolve(op.to));
          if (!a || !b) break;
          pts = arrowPoints(a, b);
        }
        const w = pts.endX - pts.x;
        const h = pts.endY - pts.y;
        const arrow: BoardElement = {
          ...base(id, 'arrow', pts.x, pts.y, Math.abs(w), Math.abs(h), now),
          points: [
            [0, 0],
            [w, h],
          ],
          lastCommittedPoint: null,
          startBinding: null,
          endBinding: null,
          startArrowhead: null,
          endArrowhead: 'arrow',
          elbowed: false,
          roundness: { type: 2 },
        };
        const els = [arrow];
        if (op.label?.trim()) {
          const tid = mk();
          arrow.boundElements = [{ type: 'text', id: tid }];
          els.push(textEl(tid, op.label, pts.x + w / 2, pts.y + h / 2, 16, now, id));
        }
        add(els);
        break;
      }
      case 'move': {
        const id = resolve(op.id);
        const el = get(id);
        if (!el) break;
        const dx = op.x !== undefined ? op.x - el.x : (op.dx ?? 0);
        const dy = op.y !== undefined ? op.y - el.y : (op.dy ?? 0);
        if (!dx && !dy) break;
        const moving = [el, ...children(id)];
        const seen = new Set<string>();
        for (const m of moving) {
          if (seen.has(m.id)) continue;
          seen.add(m.id);
          const cur = get(m.id)!;
          update(m.id, { x: cur.x + dx, y: cur.y + dy });
          // a label inside a box that sits inside a moved frame
          if (m.id !== id) for (const c of children(m.id)) if (!seen.has(c.id) && c.containerId === m.id) {
            seen.add(c.id);
            const cc = get(c.id)!;
            update(c.id, { x: cc.x + dx, y: cc.y + dy });
          }
        }
        break;
      }
      case 'update_text': {
        const id = resolve(op.id);
        const el = get(id);
        if (!el) break;
        if (el.type === 'frame') update(id, { name: op.text });
        else if (el.type === 'text') update(id, { text: op.text, originalText: op.text });
        else {
          const label = list.find((e) => !e.isDeleted && e.type === 'text' && e.containerId === id);
          if (label) update(label.id, { text: op.text, originalText: op.text });
        }
        break;
      }
      case 'delete': {
        const id = resolve(op.id);
        const el = get(id);
        if (!el) break;
        update(id, { isDeleted: true });
        for (const c of list.filter((e) => !e.isDeleted && e.containerId === id)) update(c.id, { isDeleted: true });
        // things inside a deleted frame stay, just no longer framed
        for (const c of list.filter((e) => !e.isDeleted && e.frameId === id)) update(c.id, { frameId: null });
        break;
      }
    }
  }
  return { elements: list, created, changed: [...changed] };
}

// ---------------------------------------------------------------- summary

export type BoardSummaryItem = {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  frame?: string;
};

export type BoardSummary = { count: number; truncated: boolean; items: BoardSummaryItem[] };

export const SUMMARY_MAX_ITEMS = 300;

/**
 * Compact view of the board for the agent: frames (columns) first, then shapes
 * with their label text, then free text, each with rounded position and size.
 * Labels bound inside a box are folded into the box. Images and freehand
 * strokes are listed by type only.
 */
export function summarizeScene(elements: readonly BoardElement[], max = SUMMARY_MAX_ITEMS): BoardSummary {
  const byId = live(elements);
  const items: BoardSummaryItem[] = [];
  const order = (e: BoardElement) => (e.type === 'frame' ? 0 : e.type === 'text' ? 2 : 1);
  const sorted = [...byId.values()].filter((e) => !(e.type === 'text' && e.containerId && byId.has(e.containerId))).sort((a, b) => order(a) - order(b) || a.x - b.x || a.y - b.y);
  for (const el of sorted) {
    const item: BoardSummaryItem = { id: el.id, type: el.type, x: Math.round(el.x), y: Math.round(el.y), w: Math.round(el.width ?? 0), h: Math.round(el.height ?? 0) };
    let t: string | undefined;
    if (el.type === 'frame') t = typeof el.name === 'string' ? el.name : undefined;
    else if (el.type === 'text') t = el.originalText ?? el.text;
    else {
      const label = boundTextOf(el.id, byId);
      t = label ? (label.originalText ?? label.text) : undefined;
    }
    if (t && t.trim()) item.text = t.length > 240 ? t.slice(0, 240) + '…' : t;
    if (el.frameId && byId.has(el.frameId)) item.frame = el.frameId;
    items.push(item);
  }
  return { count: items.length, truncated: items.length > max, items: items.slice(0, max) };
}

/** Plain text of a summary, for the model and for the offline summary. */
export function summaryToText(summary: BoardSummary): string {
  if (summary.items.length === 0) return 'The board is empty.';
  const lines = summary.items.map((i) => {
    const pos = '@' + i.x + ',' + i.y + ' ' + i.w + 'x' + i.h;
    const inFrame = i.frame ? ' in ' + i.frame : '';
    const label = i.text ? ' "' + i.text.replace(/\n/g, ' / ') + '"' : '';
    return '- ' + i.type + ' ' + i.id + ' ' + pos + inFrame + label;
  });
  if (summary.truncated) lines.push('- (' + (summary.count - summary.items.length) + ' more elements not listed)');
  return lines.join('\n');
}
