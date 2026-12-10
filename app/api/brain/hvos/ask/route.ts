import { NextResponse } from 'next/server';
import { z } from 'zod';
import { HvosError, hvosAsk } from '@/lib/connectors/hvos-brain';
import { localRequestRefusal } from '@/lib/local-request';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 140;

const Body = z.object({
  text: z.string().trim().min(1).max(8_000),
  history: z.array(z.unknown()).max(20).optional(),
});

/**
 * Proxy to the 3D Brain POST /api/ask. The reply is the `say` text only.
 * needsRun is reported so the UI can stay quiet; this route never calls /api/run.
 */
export async function POST(request: Request) {
  const gate = localRequestRefusal(request);
  if (gate) return NextResponse.json({ ok: false, error: gate.error }, { status: gate.status });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Ask Jarvis needs text.' }, { status: 400 });
  try {
    const result = await hvosAsk(parsed.data.text, parsed.data.history);
    return NextResponse.json({ ok: true, say: result.say, needsRun: result.needsRun, engine: result.engine });
  } catch (err) {
    if (err instanceof HvosError) {
      const status = err.code === 'timeout' ? 504 : err.code === 'off' || err.code === 'invalid' ? 400 : 502;
      return NextResponse.json({ ok: false, error: err.message }, { status });
    }
    return NextResponse.json({ ok: false, error: '3D Brain ask failed.' }, { status: 502 });
  }
}
