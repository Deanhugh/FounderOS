import { NextResponse } from 'next/server';
import { z } from 'zod';
import { boardsStatus, deleteBoard, readBoard, renameBoard, saveBoard } from '@/lib/boards/store';
import { boardErrorResponse, refused } from '@/lib/boards/http';
import type { BoardScene } from '@/lib/boards/format';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Request bodies over this are refused before parsing (board JSON plus pasted images). */
const MAX_BODY = 40 * 1024 * 1024;

function nameOf(request: Request): string {
  return new URL(request.url).searchParams.get('name')?.trim() ?? '';
}

/** One board, by ?name=. When Boards are off this answers 200 with the reason. Localhost only. */
export async function GET(request: Request) {
  const blocked = refused(request);
  if (blocked) return blocked;
  const status = boardsStatus();
  if (!status.enabled) return NextResponse.json({ ok: false, ...status });
  const name = nameOf(request);
  if (!name) return NextResponse.json({ ok: false, error: 'A board name is required.' }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, board: readBoard(name) });
  } catch (err) {
    return boardErrorResponse(err, 'The board could not be read.');
  }
}

const Scene = z.object({
  type: z.literal('excalidraw').optional(),
  version: z.number().optional(),
  source: z.string().max(500).optional(),
  elements: z.array(z.object({ id: z.string().min(1).max(100), type: z.string().min(1).max(40), x: z.number(), y: z.number() }).passthrough()).max(20_000),
  appState: z.record(z.unknown()).optional(),
  files: z.record(z.object({ id: z.string(), mimeType: z.string(), dataURL: z.string() }).passthrough()).optional(),
});
const Save = z.object({ scene: Scene, baseHash: z.string().max(128).nullable(), force: z.boolean().optional() });

async function body(request: Request): Promise<unknown> {
  const len = Number(request.headers.get('content-length') ?? '0');
  if (len > MAX_BODY) return Symbol.for('too-large');
  return request.json().catch(() => null);
}

/** Save the scene. 409 when the file changed on disk since baseHash, unless force. Localhost only. */
export async function PUT(request: Request) {
  const blocked = refused(request);
  if (blocked) return blocked;
  const raw = await body(request);
  if (raw === Symbol.for('too-large')) return NextResponse.json({ ok: false, error: 'The board is too large to save.' }, { status: 413 });
  const parsed = Save.safeParse(raw);
  const name = nameOf(request);
  if (!parsed.success || !name) return NextResponse.json({ ok: false, error: 'A board name and scene are required.' }, { status: 400 });
  const scene: BoardScene = {
    type: 'excalidraw',
    version: parsed.data.scene.version ?? 2,
    source: parsed.data.scene.source ?? '',
    elements: parsed.data.scene.elements as BoardScene['elements'],
    appState: parsed.data.scene.appState ?? {},
    files: (parsed.data.scene.files ?? {}) as BoardScene['files'],
  };
  try {
    return NextResponse.json({ ok: true, ...saveBoard(name, { scene, baseHash: parsed.data.baseHash, force: parsed.data.force }) });
  } catch (err) {
    return boardErrorResponse(err, 'The board could not be saved.');
  }
}

const Rename = z.object({ to: z.string().min(1).max(200) });

/** Rename: { to }. Never replaces another board. Localhost only. */
export async function PATCH(request: Request) {
  const blocked = refused(request);
  if (blocked) return blocked;
  const parsed = Rename.safeParse(await request.json().catch(() => null));
  const name = nameOf(request);
  if (!parsed.success || !name) return NextResponse.json({ ok: false, error: 'A board name and a new name are required.' }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, ...renameBoard(name, parsed.data.to) });
  } catch (err) {
    return boardErrorResponse(err, 'The board could not be renamed.');
  }
}

/** Delete one board file (the UI asks first). Localhost only. */
export async function DELETE(request: Request) {
  const blocked = refused(request);
  if (blocked) return blocked;
  const name = nameOf(request);
  if (!name) return NextResponse.json({ ok: false, error: 'A board name is required.' }, { status: 400 });
  try {
    deleteBoard(name);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return boardErrorResponse(err, 'The board could not be deleted.');
  }
}
