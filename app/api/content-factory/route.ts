import { NextResponse } from 'next/server';
import { localRequestRefusal } from '@/lib/local-request';
import { loadContentFactoryBoard } from '@/lib/content-factory/load';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Content Factory board from the Notion calendar, or labelled sample data. Localhost only. */
export async function GET(request: Request) {
  const blocked = localRequestRefusal(request);
  if (blocked) return NextResponse.json({ ok: false, error: blocked.error }, { status: blocked.status });
  const project = new URL(request.url).searchParams.get('project');
  return NextResponse.json(await loadContentFactoryBoard(project));
}
