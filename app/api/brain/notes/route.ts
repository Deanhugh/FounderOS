import { NextResponse } from 'next/server';
import { z } from 'zod';
import { localRequestRefusal } from '@/lib/local-request';
import { VaultWriteError, vaultWriteStatus, writeVaultNote } from '@/lib/connectors/obsidian-write';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const Body = z.object({
  title: z.string().max(200).optional(),
  filename: z.string().max(200).optional(),
  content: z.string().max(2_000_000),
  subdir: z.string().max(300).optional(),
  overwrite: z.boolean().optional(),
});

function refused(request: Request): NextResponse | null {
  const gate = localRequestRefusal(request);
  if (!gate) return null;
  return NextResponse.json({ ok: false, error: gate.error }, { status: gate.status });
}

/** Whether vault write-back is on. Never includes an absolute vault path. */
export async function GET(request: Request) {
  const blocked = refused(request);
  if (blocked) return blocked;
  return NextResponse.json({ ok: true, ...vaultWriteStatus() });
}

/** Save one markdown note under OBSIDIAN_WRITE_DIR. Localhost only. */
export async function POST(request: Request) {
  const blocked = refused(request);
  if (blocked) return blocked;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.title?.trim() && !parsed.data.filename?.trim())) {
    return NextResponse.json({ ok: false, error: 'A title or filename, and note content, are required.' }, { status: 400 });
  }
  try {
    const written = writeVaultNote(parsed.data);
    return NextResponse.json({ ok: true, path: written.path });
  } catch (err) {
    if (err instanceof VaultWriteError) {
      return NextResponse.json(
        {
          ok: false,
          error: err.message,
          code: err.code,
          ...(err.path ? { path: err.path } : {}),
          ...(err.suggested ? { suggested: err.suggested } : {}),
          ...(err.suggestedFilename ? { suggestedFilename: err.suggestedFilename } : {}),
        },
        { status: err.status },
      );
    }
    return NextResponse.json({ ok: false, error: 'The note could not be written.' }, { status: 500 });
  }
}
