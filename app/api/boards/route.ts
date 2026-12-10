import { NextResponse } from 'next/server';
import { z } from 'zod';
import { boardsStatus, createBoard, listBoards, readBoardRules } from '@/lib/boards/store';
import { boardErrorResponse, refused } from '@/lib/boards/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Boards status and list. Never includes an absolute vault path. Localhost only. */
export async function GET(request: Request) {
  const blocked = refused(request);
  if (blocked) return blocked;
  const status = boardsStatus();
  const rules = readBoardRules();
  if (!status.enabled) return NextResponse.json({ ok: true, ...status, boards: [], rules: { source: rules.source } });
  try {
    return NextResponse.json({ ok: true, ...status, boards: listBoards(), rules: { source: rules.source, path: rules.path } });
  } catch (err) {
    return boardErrorResponse(err, 'The boards folder could not be read.');
  }
}

const Create = z.object({ name: z.string().min(1).max(200) });

/** Create an empty board. Localhost only. */
export async function POST(request: Request) {
  const blocked = refused(request);
  if (blocked) return blocked;
  const parsed = Create.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'A board name is required.' }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, ...createBoard(parsed.data.name) });
  } catch (err) {
    return boardErrorResponse(err, 'The board could not be created.');
  }
}
