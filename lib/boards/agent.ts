/**
 * Boards agent: prompt, reply parsing, and the offline (stub provider) answers.
 * Pure and client-safe. The route in app/api/boards/agent calls the LLM layer.
 */
import type { BoardOp, BoardSummary, BoardSummaryItem } from '@/lib/boards/ops';
import { summaryToText } from '@/lib/boards/ops';

export type BoardAction = 'chat' | 'plan' | 'tidy' | 'summarize' | 'script';
export const BOARD_ACTIONS: readonly BoardAction[] = ['chat', 'plan', 'tidy', 'summarize', 'script'];

/** Built-in rules, used when <OBSIDIAN_BOARDS_DIR>/_board-rules.md is not in the vault. Mirrors docs/board-rules.template.md. */
export const DEFAULT_BOARD_RULES = [
  '# Board rules',
  '',
  'How the Boards agent lays out and edits boards. Edit this note in the vault',
  '(boards/_board-rules.md) to change what the agent does.',
  '',
  '## Video-planning layout',
  '- One wide column (a frame) per section, left to right, in recording order.',
  '- Name each column with its number and section: #1 Why..., #2 Set up..., #3 ...',
  '- Each column starts with a highlighted heading at the top.',
  '- Under the heading: a screenshot slot, then sticky notes with talking points.',
  '- Columns are about 520 wide and 900 tall, with an 80 gap between them.',
  '- Yellow stickies for talking points, blue for B-roll or screen recordings,',
  '  green for calls to action, pink for open questions.',
  '',
  '## Branding (Orbit Prism)',
  '- Clean and simple. Inter is the brand font; on the board use the clean sans.',
  '- Few colours, plenty of space, short lines of text.',
  '- No emojis.',
  '',
  '## Editing',
  "- Don't move shapes the user placed unless asked.",
  '- Change only what is named. Leave everything else as it is.',
  '- Put new work to the right of what is already on the board.',
  '',
].join('\n');

export const PLAN_SECTIONS = ['Why', 'Set up', 'Walkthrough', 'Results', 'Next steps'];
export const COLUMN_W = 520;
export const COLUMN_H = 900;
export const COLUMN_GAP = 80;

const OP_GUIDE = [
  'Operations (JSON objects in "ops"):',
  '- {"op":"add_frame","ref":"c1","name":"#1 Why ...","x":0,"y":0,"width":520,"height":900}  a column',
  '- {"op":"add_text","ref":"h1","text":"...","x":20,"y":20,"fontSize":28,"highlight":true,"frame":"c1"}  highlight=true makes a heading',
  '- {"op":"add_sticky","text":"...","x":20,"y":120,"color":"yellow","frame":"c1"}  colours: yellow, blue, green, pink, violet, gray',
  '- {"op":"add_rect","x":20,"y":300,"width":480,"height":270,"label":"Screenshot","color":"gray","frame":"c1"}',
  '- {"op":"add_arrow","from":"<id or ref>","to":"<id or ref>","label":"optional"}',
  '- {"op":"move","id":"<id>","x":100,"y":0}  or "dx"/"dy"',
  '- {"op":"update_text","id":"<id>","text":"..."}  for text, a labelled box, or a frame name',
  '- {"op":"delete","id":"<id>"}',
  'Use ids from the board summary for existing elements. Give new elements a short "ref" when later operations point at them.',
  'Coordinates are scene pixels; x grows right, y grows down. Elements in a frame use the same scene coordinates.',
].join('\n');

const ACTION_ASK: Record<BoardAction, string> = {
  chat: 'Do what the user asks. Return ops only when the board should change.',
  plan: 'Plan a video on the topic the user gives. Lay out one column per section in the video-planning layout, each with a highlighted heading, a screenshot slot and 2 to 4 sticky notes with talking points. Place the columns to the right of anything already on the board.',
  tidy: 'Tidy the layout: line columns up left to right with even gaps and a shared top edge, and align items inside each column. Only move things; do not add, delete or rewrite.',
  summarize: 'Summarize the board in short markdown (what the video or plan is, each section in one or two lines). Put it in "markdown". Return no ops.',
  script: 'Turn the board into a script outline in markdown: a title, then one heading per column in order with the talking points as bullets and a suggested opening line. Put it in "markdown". Return no ops.',
};

export function boardSystemPrompt(rules: string): string {
  return [
    'You are the Boards agent inside FounderOS. You help plan and prepare YouTube and marketing videos on an Excalidraw whiteboard.',
    'Follow the board rules below exactly.',
    '',
    '<board-rules>',
    rules.trim(),
    '</board-rules>',
    '',
    OP_GUIDE,
    '',
    'Answer with one JSON object and nothing else:',
    '{"reply": "one or two plain sentences for the user", "ops": [ ... ], "markdown": "only for summaries and outlines"}',
  ].join('\n');
}

export function boardUserPrompt(action: BoardAction, prompt: string, summary: BoardSummary, boardName: string): string {
  return [
    'Board: ' + boardName,
    'Task: ' + ACTION_ASK[action],
    prompt.trim() ? 'User: ' + prompt.trim() : '',
    '',
    'Current board (' + summary.count + ' elements):',
    summaryToText(summary),
  ]
    .filter((l, i) => l !== '' || i > 2)
    .join('\n');
}

export type AgentAnswer = { reply: string; ops: unknown[]; markdown?: string };

/** Pull the JSON answer out of a model reply (bare, or in a json code fence). Falls back to plain text. */
export function parseAgentReply(text: string): AgentAnswer {
  const fence = /```(?:json)?\s*\n([\s\S]*?)```/.exec(text);
  const candidates = [fence?.[1], text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)].filter((c): c is string => !!c && c.trim().startsWith('{'));
  for (const c of candidates) {
    try {
      const obj = JSON.parse(c) as { reply?: unknown; ops?: unknown; markdown?: unknown };
      if (obj && typeof obj === 'object') {
        return {
          reply: typeof obj.reply === 'string' ? obj.reply : '',
          ops: Array.isArray(obj.ops) ? obj.ops : [],
          ...(typeof obj.markdown === 'string' && obj.markdown.trim() ? { markdown: obj.markdown } : {}),
        };
      }
    } catch {
      // try the next candidate
    }
  }
  return { reply: text.trim(), ops: [] };
}

// ---------------------------------------------------------------- offline answers (stub provider)

/** Right edge of what is on the board, so new columns never cover it. */
export function freeOriginX(summary: BoardSummary): number {
  if (summary.items.length === 0) return 0;
  return Math.max(...summary.items.map((i) => i.x + i.w)) + 200;
}

/** The video-planning layout for a topic, built without a model. */
export function planOps(topic: string, originX = 0, originY = 0, sections: readonly string[] = PLAN_SECTIONS): BoardOp[] {
  const t = topic.trim() || 'this video';
  const ops: BoardOp[] = [];
  sections.forEach((section, i) => {
    const x = originX + i * (COLUMN_W + COLUMN_GAP);
    const ref = 'col' + (i + 1);
    const name = '#' + (i + 1) + ' ' + section + (i === 0 ? ' ' + t : '');
    ops.push({ op: 'add_frame', ref, name, x, y: originY, width: COLUMN_W, height: COLUMN_H });
    ops.push({ op: 'add_text', text: name, x: x + 20, y: originY + 24, fontSize: 28, highlight: true, frame: ref });
    ops.push({ op: 'add_rect', x: x + 20, y: originY + 110, width: COLUMN_W - 40, height: 270, label: 'Screenshot', color: 'gray', frame: ref });
    ops.push({ op: 'add_sticky', text: 'Talking point for ' + section.toLowerCase(), x: x + 20, y: originY + 410, width: 230, height: 140, color: 'yellow', frame: ref });
    ops.push({ op: 'add_sticky', text: 'B-roll or screen recording', x: x + 270, y: originY + 410, width: 230, height: 140, color: 'blue', frame: ref });
  });
  ops.push({ op: 'add_sticky', text: 'Call to action', x: originX + (sections.length - 1) * (COLUMN_W + COLUMN_GAP) + 20, y: originY + 580, width: 230, height: 120, color: 'green', frame: 'col' + sections.length });
  return ops;
}

/** Frames left to right, even gaps, shared top edge. Moves frames only (their contents move with them). */
export function tidyOps(summary: BoardSummary, gap = COLUMN_GAP): BoardOp[] {
  const frames = summary.items.filter((i) => i.type === 'frame').sort((a, b) => a.x - b.x);
  if (frames.length === 0) return [];
  const top = Math.min(...frames.map((f) => f.y));
  let x = frames[0]!.x;
  const ops: BoardOp[] = [];
  for (const f of frames) {
    if (f.x !== x || f.y !== top) ops.push({ op: 'move', id: f.id, x, y: top });
    x += f.w + gap;
  }
  return ops;
}

type Column = { title: string; notes: string[] };

/** Columns in reading order with the text inside each, then text outside any column. */
export function boardColumns(summary: BoardSummary): { columns: Column[]; loose: string[] } {
  const frames = summary.items.filter((i) => i.type === 'frame').sort((a, b) => a.x - b.x);
  const byFrame = new Map<string, BoardSummaryItem[]>();
  const loose: string[] = [];
  for (const i of summary.items) {
    if (i.type === 'frame' || !i.text) continue;
    if (i.frame) byFrame.set(i.frame, [...(byFrame.get(i.frame) ?? []), i]);
    else loose.push(i.text);
  }
  const columns = frames.map((f) => {
    const title = f.text ?? 'Untitled section';
    const notes = (byFrame.get(f.id) ?? [])
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((n) => n.text!)
      .filter((n) => n.trim() && n.trim() !== title.trim() && n.trim() !== 'Screenshot');
    return { title, notes };
  });
  return { columns, loose };
}

export function offlineSummary(summary: BoardSummary, boardName: string): string {
  const { columns, loose } = boardColumns(summary);
  if (columns.length === 0 && loose.length === 0) return '# ' + boardName + '\n\nThe board is empty.';
  const lines = ['# ' + boardName + ': summary', ''];
  if (columns.length) {
    lines.push(columns.length + ' sections, left to right:', '');
    for (const c of columns) lines.push('- **' + c.title + '**' + (c.notes.length ? ': ' + c.notes.map((n) => n.replace(/\n/g, ' ')).join('; ') : ''));
  }
  if (loose.length) lines.push('', 'Other notes:', '', ...loose.map((l) => '- ' + l.replace(/\n/g, ' ')));
  return lines.join('\n');
}

export function offlineScript(summary: BoardSummary, boardName: string): string {
  const { columns, loose } = boardColumns(summary);
  const lines = ['# ' + boardName + ': script outline', ''];
  if (columns.length === 0) {
    lines.push('No sections on the board yet. Add columns (frames) to get an outline.');
    if (loose.length) lines.push('', ...loose.map((l) => '- ' + l.replace(/\n/g, ' ')));
    return lines.join('\n');
  }
  columns.forEach((c) => {
    lines.push('## ' + c.title, '');
    if (c.notes.length) for (const n of c.notes) lines.push('- ' + n.replace(/\n/g, ' '));
    else lines.push('- (no notes yet)');
    lines.push('');
  });
  return lines.join('\n').trimEnd();
}

export const OFFLINE_NOTE = 'The AI provider is the offline stub (LLM_PROVIDER=stub), so this answer comes from the built-in template, not a model.';

/** What the stub provider answers for each action. Deterministic and network-free. */
export function offlineAnswer(action: BoardAction, prompt: string, summary: BoardSummary, boardName: string): AgentAnswer {
  switch (action) {
    case 'plan':
      return { reply: 'Laid out ' + PLAN_SECTIONS.length + ' section columns for "' + (prompt.trim() || 'this video') + '". ' + OFFLINE_NOTE, ops: planOps(prompt, freeOriginX(summary)) };
    case 'tidy': {
      const ops = tidyOps(summary);
      return { reply: (ops.length ? 'Lined up the columns left to right.' : 'The columns are already lined up.') + ' ' + OFFLINE_NOTE, ops };
    }
    case 'summarize':
      return { reply: 'Here is a summary of the board. ' + OFFLINE_NOTE, ops: [], markdown: offlineSummary(summary, boardName) };
    case 'script':
      return { reply: 'Here is a script outline from the board. ' + OFFLINE_NOTE, ops: [], markdown: offlineScript(summary, boardName) };
    default:
      return { reply: 'The offline stub cannot follow free-form requests. Use a quick action, or set LLM_PROVIDER to gateway or openai for the full agent.', ops: [] };
  }
}
