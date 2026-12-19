import { NextResponse } from 'next/server';
import { localRequestRefusal } from '@/lib/local-request';
import { loadLocalBusinessBoard } from '@/lib/gtm/load';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Read-only Local Business runs from the vault, or labelled sample data. Localhost only. */
export async function GET(request: Request) {
  const blocked = localRequestRefusal(request);
  if (blocked) return NextResponse.json({ ok: false, error: blocked.error }, { status: blocked.status });
  const runId = new URL(request.url).searchParams.get('run');
  return NextResponse.json(loadLocalBusinessBoard(runId));
}
