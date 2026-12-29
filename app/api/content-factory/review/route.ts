import { NextResponse } from 'next/server';
import { localRequestRefusal } from '@/lib/local-request';
import { applyReviewAction } from '@/lib/content-factory/review';
import { loadContentFactoryBoard, reviewCards } from '@/lib/content-factory/load';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  const blocked = localRequestRefusal(request);
  if (blocked) return NextResponse.json({ ok: false, error: blocked.error }, { status: blocked.status });
  const board = await loadContentFactoryBoard();
  return NextResponse.json({ ...board, cards: reviewCards(board) });
}

export async function POST(request: Request) {
  const blocked = localRequestRefusal(request);
  if (blocked) return NextResponse.json({ ok: false, error: blocked.error }, { status: blocked.status });
  let body: { id?: string; action?: string; comment?: string };
  try {
    body = (await request.json()) as { id?: string; action?: string; comment?: string };
  } catch {
    return NextResponse.json({ ok: false, error: 'Expected JSON body.' }, { status: 400 });
  }
  if (!body.id || (body.action !== 'approve' && body.action !== 'send-back')) {
    return NextResponse.json({ ok: false, error: 'id and action are required.' }, { status: 400 });
  }
  const result = await applyReviewAction({ id: body.id, action: body.action, comment: body.comment });
  return NextResponse.json(result, { status: result.ok ? 200 : 409 });
}
