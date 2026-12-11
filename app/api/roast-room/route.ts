import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/data';
import { estimateCalls } from '@/lib/roast-room/estimate';
import { MISSING_KEY_MESSAGE, redactKey } from '@/lib/roast-room/key';
import { isModelId } from '@/lib/roast-room/models';
import { verdictPdf } from '@/lib/roast-room/pdf';
import { loadRoastPage } from '@/lib/roast-room/page-data';
import { readSession, startCouncil } from '@/lib/roast-room/runner';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RunBody = z.object({
  action: z.literal('run'),
  prompt: z.string().trim().min(10).max(8000),
  mode: z.enum(['full', 'quick']).default('full'),
});

const SettingsBody = z.object({
  action: z.literal('settings'),
  seatModel: z.string().trim(),
  chairModel: z.string().trim(),
});

function fileName(title: string, ext: string): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'verdict';
  return `${slug}.${ext}`;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  const format = url.searchParams.get('format');

  if (id && (format === 'pdf' || format === 'md')) {
    const session = readSession(id);
    if (!session?.verdictMd) return NextResponse.json({ error: 'This council has no verdict to export.' }, { status: 404 });
    if (format === 'md') {
      return new NextResponse(session.verdictMd, {
        headers: {
          'content-type': 'text/markdown; charset=utf-8',
          'content-disposition': `attachment; filename="${fileName(session.title, 'md')}"`,
        },
      });
    }
    const pdf = verdictPdf(session.verdictMd);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${fileName(session.title, 'pdf')}"`,
      },
    });
  }

  if (id) {
    const session = readSession(id);
    if (!session) return NextResponse.json({ error: 'No council with that id.' }, { status: 404 });
    return NextResponse.json({ session, sessions: getDb().roast.list() });
  }

  const page = loadRoastPage(null);
  return NextResponse.json({
    configured: page.configured,
    message: page.message,
    seats: page.seats,
    defaultBoard: page.defaultBoard,
    estimate: page.estimate,
    settings: page.settings,
    sessions: page.sessions,
    disclaimer: page.disclaimer,
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const run = RunBody.safeParse(body);
  if (run.success) {
    try {
      const started = startCouncil(run.data.prompt, run.data.mode);
      const estimate = estimateCalls(run.data.mode);
      return NextResponse.json({ id: started.id, status: 'running', estimate });
    } catch (err) {
      const message = redactKey(err instanceof Error ? err.message : 'The council could not start.');
      const status = message === MISSING_KEY_MESSAGE ? 400 : 500;
      return NextResponse.json({ error: message }, { status });
    }
  }
  const settings = SettingsBody.safeParse(body);
  if (settings.success) {
    if (!isModelId(settings.data.seatModel) || !isModelId(settings.data.chairModel)) {
      return NextResponse.json({ error: 'Model ids use letters, numbers, and . _ : - only.' }, { status: 400 });
    }
    const saved = getDb().roast.saveSettings({ seatModel: settings.data.seatModel, chairModel: settings.data.chairModel });
    return NextResponse.json({ settings: saved });
  }
  return NextResponse.json({ error: 'Send a question to run, or seat and chair model ids to save.' }, { status: 400 });
}
