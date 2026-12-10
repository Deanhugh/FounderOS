import { NextResponse } from 'next/server';
import { z } from 'zod';
import { chat, llmProviderName } from '@/lib/connectors/llm';
import { readBoardRules } from '@/lib/boards/store';
import { refused } from '@/lib/boards/http';
import { BOARD_ACTIONS, boardSystemPrompt, boardUserPrompt, offlineAnswer, parseAgentReply, type BoardAction } from '@/lib/boards/agent';
import { MAX_OPS, SUMMARY_MAX_ITEMS, type BoardSummary } from '@/lib/boards/ops';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const Item = z.object({
  id: z.string().max(100),
  type: z.string().max(40),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  text: z.string().max(1_000).optional(),
  frame: z.string().max(100).optional(),
});
const Body = z.object({
  action: z.enum(BOARD_ACTIONS as [BoardAction, ...BoardAction[]]),
  prompt: z.string().max(4_000).default(''),
  board: z.string().max(200).default('Board'),
  summary: z.object({ count: z.number(), truncated: z.boolean(), items: z.array(Item).max(SUMMARY_MAX_ITEMS) }),
});

/**
 * The Boards agent. Takes a compact board summary, returns a short reply,
 * proposed operations (the client validates and applies them) and, for
 * summaries and outlines, markdown. Uses the same LLM provider as the Wizard;
 * LLM_PROVIDER=stub answers from built-in templates with no network call.
 * Localhost only.
 */
export async function POST(request: Request) {
  const blocked = refused(request);
  if (blocked) return blocked;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'An action and a board summary are required.' }, { status: 400 });
  const { action, prompt, board, summary } = parsed.data;
  if (action === 'plan' && !prompt.trim()) return NextResponse.json({ ok: false, error: 'Type the video topic first.' }, { status: 400 });

  const provider = llmProviderName();
  const rules = readBoardRules();
  if (provider === 'stub') {
    const answer = offlineAnswer(action, prompt, summary as BoardSummary, board);
    return NextResponse.json({ ok: true, provider, offline: true, rulesSource: rules.source, ...answer, ops: answer.ops.slice(0, MAX_OPS) });
  }
  try {
    const result = await chat({
      system: boardSystemPrompt(rules.text),
      messages: [{ role: 'user', content: boardUserPrompt(action, prompt, summary as BoardSummary, board) }],
    });
    const answer = parseAgentReply(result.text);
    const ops = action === 'summarize' || action === 'script' ? [] : answer.ops.slice(0, MAX_OPS);
    return NextResponse.json({ ok: true, provider, offline: false, rulesSource: rules.source, reply: answer.reply, ops, ...(answer.markdown ? { markdown: answer.markdown } : {}) });
  } catch (err) {
    const message = err instanceof Error && err.message ? err.message : 'The agent could not answer.';
    return NextResponse.json({ ok: false, provider, error: message }, { status: 502 });
  }
}
