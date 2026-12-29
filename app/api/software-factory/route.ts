import { NextResponse } from 'next/server';
import { localRequestRefusal } from '@/lib/local-request';
import { loadSoftwareFactoryBoard } from '@/lib/software-factory/load';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Read-only Software Factory board. Sample data when keys are missing. Localhost only. */
export async function GET(request: Request) {
  const blocked = localRequestRefusal(request);
  if (blocked) return NextResponse.json({ ok: false, error: blocked.error }, { status: blocked.status });
  const url = new URL(request.url);
  const data = await loadSoftwareFactoryBoard({
    project: url.searchParams.get('project'),
    sample: url.searchParams.get('sample') === '1',
  });
  return NextResponse.json(data);
}
