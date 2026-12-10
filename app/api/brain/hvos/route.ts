import { NextResponse } from 'next/server';
import { hvosPanel } from '@/lib/connectors/hvos-brain';
import { localRequestRefusal } from '@/lib/local-request';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** 3D Brain status, graph summary, and recent events. Connected only after GET /api/jarvis succeeds. */
export async function GET(request: Request) {
  const gate = localRequestRefusal(request);
  if (gate) return NextResponse.json({ ok: false, error: gate.error }, { status: gate.status });
  const panel = await hvosPanel();
  return NextResponse.json({ ok: true, ...panel });
}
