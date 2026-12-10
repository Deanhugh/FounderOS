import { describe, expect, test } from 'vitest';
import { applyOps, BOARD_COLORS, MAX_OPS, summarizeScene, validateOps, type BoardOp } from '@/lib/boards/ops';
import { offlineAnswer, parseAgentReply, planOps, PLAN_SECTIONS, tidyOps } from '@/lib/boards/agent';
import type { BoardElement } from '@/lib/boards/format';

const user: BoardElement[] = [
  { id: 'userText', type: 'text', x: 0, y: 0, width: 100, height: 20, text: 'mine', originalText: 'mine' },
  { id: 'userBox', type: 'rectangle', x: 0, y: 100, width: 200, height: 100, boundElements: [{ type: 'text', id: 'boxLabel' }] },
  { id: 'boxLabel', type: 'text', x: 10, y: 110, width: 80, height: 20, text: 'label', originalText: 'label', containerId: 'userBox' },
  { id: 'frameA', type: 'frame', x: 1000, y: 0, width: 520, height: 900, name: '#1 Why' },
  { id: 'inFrame', type: 'text', x: 1020, y: 30, width: 80, height: 20, text: 'note', originalText: 'note', frameId: 'frameA' },
];

let n = 0;
const ids = () => 'new' + ++n;

describe('agent operations: validation', () => {
  test('a good list passes; refs can be used by later operations', () => {
    const raw = [
      { op: 'add_frame', ref: 'c1', name: '#2 Set up', x: 2000, y: 0, width: 520, height: 900 },
      { op: 'add_text', ref: 'h', text: '#2 Set up', x: 2020, y: 20, highlight: true, frame: 'c1' },
      { op: 'add_sticky', text: 'Install', x: 2020, y: 120, color: 'yellow', frame: 'c1' },
      { op: 'add_arrow', from: 'frameA', to: 'c1' },
      { op: 'update_text', id: 'userBox', text: 'renamed' },
      { op: 'move', id: 'inFrame', dx: 10 },
      { op: 'delete', id: 'userText' },
    ];
    const { ops, rejected } = validateOps(raw, user);
    expect(rejected).toEqual([]);
    expect(ops).toHaveLength(7);
  });

  test('bad operations are rejected one by one with a reason; the rest still apply', () => {
    const raw = [
      { op: 'explode' },
      { op: 'add_text', text: '', x: 0, y: 0 },
      { op: 'add_text', text: 'far', x: 1e9, y: 0 },
      { op: 'move', id: 'ghost', x: 1 },
      { op: 'move', id: 'userText' },
      { op: 'update_text', id: 'frameA', text: 'ok' },
      { op: 'delete', id: 'userText' },
      { op: 'move', id: 'userText', x: 5 },
      { op: 'add_sticky', text: 'x', x: 0, y: 0, frame: 'userBox' },
      { op: 'add_arrow', from: 'userBox' },
      { op: 'add_arrow', from: 'userBox', to: 'userBox' },
      { op: 'add_text', ref: 'userBox', text: 'dup', x: 0, y: 0 },
      { op: 'add_sticky', text: 'x', x: 0, y: 0, color: 'red' },
      'not an object',
    ];
    const { ops, rejected } = validateOps(raw, user);
    expect(ops.map((o) => o.op)).toEqual(['update_text', 'delete']);
    expect(rejected.map((r) => r.index)).toEqual([0, 1, 2, 3, 4, 7, 8, 9, 10, 11, 12, 13]);
    expect(rejected.every((r) => r.reason.length > 0)).toBe(true);
  });

  test('a ref cannot be used before it is made, and the list is capped', () => {
    expect(validateOps([{ op: 'add_sticky', text: 'x', x: 0, y: 0, frame: 'later' }], user).rejected).toHaveLength(1);
    const many = Array.from({ length: MAX_OPS + 5 }, (_, i) => ({ op: 'add_text', text: 't' + i, x: i, y: 0 }));
    const r = validateOps(many, []);
    expect(r.ops).toHaveLength(MAX_OPS);
    expect(r.rejected).toHaveLength(5);
    expect(validateOps({ ops: [] }, []).rejected).toHaveLength(1);
  });
});

describe('agent operations: applying', () => {
  test('adds elements with Excalidraw fields; headings and stickies are boxes with a bound label; frame children get frameId', () => {
    const ops = validateOps(
      [
        { op: 'add_frame', ref: 'c1', name: '#2 Set up', x: 2000, y: 0, width: 520, height: 900 },
        { op: 'add_text', text: '#2 Set up', x: 2020, y: 20, highlight: true, frame: 'c1' },
        { op: 'add_sticky', text: 'Install', x: 2020, y: 120, color: 'blue', frame: 'c1' },
      ],
      user,
    ).ops;
    const r = applyOps(user, ops, { now: 1, makeId: ids });
    const created = r.elements.filter((e) => r.created.includes(e.id));
    expect(created.map((e) => e.type)).toEqual(['frame', 'rectangle', 'text', 'rectangle', 'text']);
    const frame = created[0]!;
    expect(frame.name).toBe('#2 Set up');
    for (const e of created.slice(1)) expect(e.frameId).toBe(frame.id);
    const heading = created[1]!;
    expect(heading.backgroundColor).toBe(BOARD_COLORS.highlight);
    expect(heading.boundElements).toEqual([{ type: 'text', id: created[2]!.id }]);
    expect(created[2]!.containerId).toBe(heading.id);
    expect(created[3]!.backgroundColor).toBe(BOARD_COLORS.blue);
    for (const e of created) {
      expect(typeof e.seed).toBe('number');
      expect(e.version).toBe(1);
      expect(e.isDeleted).toBe(false);
    }
    // nothing the user placed changed
    expect(r.changed).toEqual([]);
    for (const u of user) expect(r.elements.find((e) => e.id === u.id)).toBe(u);
  });

  test('move carries labels and frame contents; update_text edits the bound label; delete marks deleted', () => {
    const ops: BoardOp[] = [
      { op: 'move', id: 'userBox', dx: 50, dy: 0 },
      { op: 'move', id: 'frameA', x: 1100, y: 0 },
      { op: 'update_text', id: 'userBox', text: 'new label' },
      { op: 'delete', id: 'userText' },
    ];
    const r = applyOps(user, ops, { now: 2, makeId: ids });
    const by = (id: string) => r.elements.find((e) => e.id === id)!;
    expect(by('userBox').x).toBe(50);
    expect(by('boxLabel').x).toBe(60);
    expect(by('frameA').x).toBe(1100);
    expect(by('inFrame').x).toBe(1120);
    expect(by('boxLabel').text).toBe('new label');
    expect(by('boxLabel').originalText).toBe('new label');
    expect(by('userText').isDeleted).toBe(true);
    expect(by('userBox').version).toBeGreaterThan(1);
    expect(user[0]!.isDeleted).toBeUndefined(); // the input is not mutated
    expect(r.changed.sort()).toEqual(['boxLabel', 'frameA', 'inFrame', 'userBox', 'userText'].sort());
  });

  test('an arrow between two elements runs edge to edge', () => {
    const r = applyOps(user, validateOps([{ op: 'add_arrow', from: 'userBox', to: 'frameA', label: 'then' }], user).ops, { makeId: ids });
    const arrow = r.elements.find((e) => e.type === 'arrow')!;
    expect(arrow.x).toBe(200);
    expect(arrow.points).toEqual([
      [0, 0],
      [800, 300],
    ]);
  });
});

describe('agent: summary, replies and the offline stub', () => {
  test('the summary folds labels into their boxes and lists frames first', () => {
    const s = summarizeScene(user);
    expect(s.items[0]).toMatchObject({ id: 'frameA', type: 'frame', text: '#1 Why' });
    expect(s.items.find((i) => i.id === 'userBox')?.text).toBe('label');
    expect(s.items.some((i) => i.id === 'boxLabel')).toBe(false);
    expect(s.items.find((i) => i.id === 'inFrame')?.frame).toBe('frameA');
  });

  test('model replies are read from bare JSON, a json fence, or fall back to text', () => {
    expect(parseAgentReply('{"reply":"ok","ops":[{"op":"delete","id":"a"}]}')).toEqual({ reply: 'ok', ops: [{ op: 'delete', id: 'a' }] });
    expect(parseAgentReply('Sure!\n```json\n{"reply":"done","ops":[],"markdown":"# x"}\n```')).toEqual({ reply: 'done', ops: [], markdown: '# x' });
    expect(parseAgentReply('just words')).toEqual({ reply: 'just words', ops: [] });
  });

  test('stub "Plan a video" builds valid columns to the right of the board', () => {
    const s = summarizeScene(user);
    const answer = offlineAnswer('plan', 'Obsidian for beginners', s, 'Board');
    const { ops, rejected } = validateOps(answer.ops, user);
    expect(rejected).toEqual([]);
    const frames = ops.filter((o) => o.op === 'add_frame');
    expect(frames).toHaveLength(PLAN_SECTIONS.length);
    expect((frames[0] as { name: string }).name).toBe('#1 Why Obsidian for beginners');
    expect(Math.min(...frames.map((f) => (f as { x: number }).x))).toBeGreaterThan(1520);
    expect(answer.reply).toMatch(/stub/);
  });

  test('stub tidy only moves frames; summary and outline return markdown and no ops', () => {
    const plan = applyOps([], validateOps(planOps('X'), []).ops, { makeId: ids }).elements;
    const messy = plan.map((e) => (e.type === 'frame' && e.name === '#2 Set up' ? { ...e, y: 140 } : e));
    const ops = tidyOps(summarizeScene(messy));
    expect(ops.length).toBeGreaterThan(0);
    expect(ops.every((o) => o.op === 'move')).toBe(true);
    const summary = offlineAnswer('summarize', '', summarizeScene(plan), 'Video');
    expect(summary.ops).toEqual([]);
    expect(summary.markdown).toContain('#1 Why X');
    const script = offlineAnswer('script', '', summarizeScene(plan), 'Video');
    expect(script.markdown).toContain('## #2 Set up');
    expect(offlineAnswer('chat', 'hello', summarizeScene(plan), 'Video').ops).toEqual([]);
  });
});
