import { NextResponse } from 'next/server';
import { localRequestRefusal } from '@/lib/local-request';
import { BoardError } from '@/lib/boards/store';

export function refused(request: Request): NextResponse | null {
  const gate = localRequestRefusal(request);
  if (!gate) return null;
  return NextResponse.json({ ok: false, error: gate.error }, { status: gate.status });
}

export function boardErrorResponse(err: unknown, fallback: string): NextResponse {
  if (err instanceof BoardError) {
    return NextResponse.json(
      { ok: false, error: err.message, code: err.code, ...(err.currentHash ? { currentHash: err.currentHash } : {}) },
      { status: err.status },
    );
  }
  return NextResponse.json({ ok: false, error: fallback }, { status: 500 });
}
