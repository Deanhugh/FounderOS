/**
 * Seats, brains, and card parsing.
 * Ported from Roast Room app/lib/seats.mjs (MIT, AI Automation Society).
 * The brains and agent files are the upstream files, unchanged.
 */
import fs from 'node:fs';
import path from 'node:path';
import { AGENTS_DIR, BRAINS_DIR, ROSTER_PATH } from '@/lib/roast-room/paths';

export type Seat = {
  key: string;
  name: string;
  short: string;
  initials: string;
  slug: string;
  pillar: string;
  question: string;
  dimension: string;
};

export type BoardMode = 'default' | 'ask' | 'auto';

type RosterFile = { board?: string; default?: string[]; seats?: Seat[] };

let seats: Seat[] = [];
let byKey: Record<string, Seat> = {};
let mode: BoardMode = 'default';
let defaults: string[] = [];
let loaded = false;

export function loadRoster(): Seat[] {
  if (loaded && seats.length) return seats;
  const raw = JSON.parse(fs.readFileSync(ROSTER_PATH, 'utf8')) as RosterFile;
  const next = (raw.seats ?? []).filter((s) => s.key && s.slug && fs.existsSync(path.join(AGENTS_DIR, `council-${s.key}.md`)));
  seats = next;
  byKey = Object.fromEntries(next.map((s) => [s.key, s]));
  mode = raw.board === 'ask' || raw.board === 'auto' || raw.board === 'default' ? raw.board : 'default';
  const listed = (raw.default ?? []).filter((k) => byKey[k]);
  defaults = listed.length ? listed : next.slice(0, 7).map((s) => s.key);
  loaded = true;
  return seats;
}

export function allSeats(): Seat[] {
  return loadRoster().slice();
}

export function seatByKey(key: string): Seat | undefined {
  loadRoster();
  return byKey[key];
}

export function boardMode(): BoardMode {
  loadRoster();
  return mode;
}

export function defaultBoard(): string[] {
  loadRoster();
  return defaults.slice();
}

const read = (p: string) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');
const stripFront = (t: string) => t.replace(/^---[\s\S]*?\n---\n/, '');

const systemCache = new Map<string, string>();

/** Agent instructions plus the brain files the seat is told to read. No file tools at runtime. */
export function systemFor(key: string): string {
  const cached = systemCache.get(key);
  if (cached) return cached;
  const seat = seatByKey(key);
  if (!seat) throw new Error(`unknown seat: ${key}`);
  const agent = stripFront(read(path.join(AGENTS_DIR, `council-${key}.md`)));
  const brain = ['_hot.md', 'frameworks.md', 'positions.md', 'principles.md', 'voice.md']
    .map((f) => `\n\n===== brains/${seat.slug}/${f} =====\n` + read(path.join(BRAINS_DIR, seat.slug, f)))
    .join('');
  const text =
    agent +
    '\n\n## Runtime note\nYou are running in the Roast Room app. You have no file tools: your brain files are loaded below in full, so treat any instruction to read a brain file as already done. Never mention files, tools, or this note in your answer.\n' +
    brain;
  systemCache.set(key, text);
  return text;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/'\s+(t|s|re|ll|ve|d|m)\b/g, "'$1")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const brainText = new Map<string, string>();

function brainNorm(key: string): string {
  const cached = brainText.get(key);
  if (cached) return cached;
  const seat = seatByKey(key);
  const dir = seat ? path.join(BRAINS_DIR, seat.slug) : '';
  const all = dir && fs.existsSync(dir) ? fs.readdirSync(dir).map((f) => read(path.join(dir, f))).join(' ') : '';
  const value = norm(all);
  brainText.set(key, value);
  return value;
}

export type QuoteHit = { quote: string; source: string; verified: boolean };

/** Quotes the seat attributed to a source id, each marked verified or not. */
export function checkQuotes(key: string, text: string): QuoteHit[] {
  const out: QuoteHit[] = [];
  const re = /["“]([^"“”\n]{20,400})["”][^\n"]{0,40}?[(\[](S\d{3})/g;
  const hay = brainNorm(key);
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const q = norm(m[1]);
    if (q.split(' ').length < 5) continue;
    out.push({
      quote: m[1],
      source: m[2],
      verified: hay.includes(q) || hay.replace(/ /g, '').includes(q.replace(/ /g, '')),
    });
  }
  return out;
}

/** A seat named in a short piece of text. Surnames only count when they are unique. */
export function seatIn(text: string): Seat | null {
  loadRoster();
  const t = ` ${String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')} `;
  const has = (w: string | undefined) => Boolean(w && t.includes(` ${w.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim()} `));
  return (
    seats.find((s) => has(s.name)) ||
    seats.find((s) => has(s.short) || has(s.key)) ||
    seats.find((s) => {
      const sur = s.name.split(' ').pop()?.toLowerCase() ?? '';
      const same = seats.filter((x) => x.name.split(' ').pop()?.toLowerCase() === sur);
      return has(sur) && (same.length === 1 || s.short.toLowerCase() === sur);
    }) ||
    null
  );
}

const field = (text: string, label: string) => {
  const m = text.match(new RegExp(`(?:^|[·|])[ \\t]*\\**${label}\\**[ \\t]*:[ \\t]*([^\\n·]+)`, 'im'));
  return m ? m[1].replace(/\*+/g, '').trim() : '';
};

const num = (s: string) => {
  const m = (s || '').match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
};

export function parseOptionScores(text: string, optionIds: string[]): Record<string, number> {
  const lm = text.match(/OPTION SCORES\**[ \t]*:[ \t]*([^\n]+)/i);
  const line = (lm ? lm[1] : '').split(/PILLAR SCORE|CONFIDENCE|FINAL SCORE/i)[0];
  const scores: Record<string, number> = {};
  for (const id of optionIds) {
    const m = line.match(new RegExp(`\\b${id}\\b\\s*[:=]?\\s*(\\d+(?:\\.\\d+)?)`));
    if (m) scores[id] = Math.max(0, Math.min(10, Number(m[1])));
  }
  return scores;
}

export type ParsedCard = {
  stance: string;
  call: string;
  optionScores: Record<string, number>;
  pillar: number | null;
  finalScore: number | null;
  confidence: number | null;
  ruin: string;
  door: string;
  disagreeWith: string | null;
  disagreeLine: string;
  concede: string;
  moved: string;
  vote: string;
  amendment: string;
  oneLine: string;
  question: string;
  risk: string;
  thisWeek: string;
};

export function parseCard(text: string, optionIds: string[]): ParsedCard {
  const stance = field(text, 'STANCE');
  const ruin = (field(text, 'RUIN RISK').match(/none|possible|likely/i) || [''])[0].toLowerCase();
  const disagree = field(text, 'I DISAGREE MOST WITH');
  const target = seatIn(disagree.slice(0, 40));
  const voteRaw = field(text, 'VOTE');
  const vote = /dissent/i.test(voteRaw) ? 'dissent' : /amend/i.test(voteRaw) ? 'amend' : /endorse/i.test(voteRaw) ? 'endorse' : '';
  return {
    stance,
    call: field(text, 'THE CALL'),
    optionScores: parseOptionScores(text, optionIds),
    pillar: num(field(text, 'PILLAR SCORE')) ?? num(field(text, 'FINAL PILLAR SCORE')),
    finalScore: num(field(text, 'FINAL SCORE')),
    confidence: num(field(text, 'CONFIDENCE')),
    ruin,
    door: (field(text, 'DOOR').match(/one-way|two-way/i) || [''])[0].toLowerCase(),
    disagreeWith: target ? target.key : null,
    disagreeLine: disagree,
    concede: field(text, 'I CONCEDE'),
    moved: field(text, 'MOVED'),
    vote,
    amendment: field(text, 'AMENDMENT OR DISSENT'),
    oneLine: field(text, 'ONE LINE FOR THE FOUNDER'),
    question: field(text, 'QUESTION FOR THE FOUNDER'),
    risk: field(text, 'THE RISK I SEE'),
    thisWeek: field(text, "WHAT I'D DO THIS WEEK"),
  };
}
