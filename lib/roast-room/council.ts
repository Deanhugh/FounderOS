/**
 * The council: setup, three rounds, a scored verdict.
 * Ported from Roast Room app/lib/council.mjs (MIT, AI Automation Society).
 * The model calls go through lib/roast-room/provider.ts instead of Anthropic.
 */
import type { ModelProvider, Usage } from '@/lib/roast-room/provider';
import { S } from '@/lib/roast-room/schema';
import { RUIN_CAP_NOTE, applyRuinCap, bandFor } from '@/lib/roast-room/scoring';
import {
  allSeats,
  boardMode,
  checkQuotes,
  defaultBoard,
  parseCard,
  seatByKey,
  systemFor,
  type ParsedCard,
  type QuoteHit,
  type Seat,
} from '@/lib/roast-room/seats';

export const DISCLAIMER =
  'Simulated advisors built from each person\'s public work. They are not the people and do not speak for them.';

export type RoastMode = 'full' | 'quick';

export type Option = { id: string; label: string };
export type Weight = { weight: number; reason: string };
export type Card = { text: string; parsed: ParsedCard; quotes: QuoteHit[] };
export type OptionScore = { score: number | null; math: string };

export type Draft = {
  option: string;
  label: string;
  recommendation: string;
  conditions: string[];
  next_steps: string[];
  cheapest_test: string;
  kill_criteria: string;
};

export type Verdict = {
  label: string;
  call: string;
  override_note: string;
  why: { point: string; seat: string; framework: string }[];
  fights: { crux: string; story: string }[];
  minority: { seat: string; quote: string; would_have_to_be_true: string };
  amendments: { seat: string; amendment: string; adopted: boolean; reason: string }[];
  conditions: string[];
  next_steps: { when: string; action: string }[];
  cheapest_test: string;
  kill_criteria: string;
  revisit: string;
  recommended: string;
  scores: Record<string, OptionScore>;
  spread: number;
  confidence: number | null;
  support: number | null;
  votes: Record<string, number> | null;
  ruinSeats: string[];
  capped: boolean;
  disclaimer: string;
};

export type CouncilState = {
  prompt: string;
  mode: RoastMode;
  pick: boolean;
  board: string[];
  seats: string[];
  title?: string;
  decision?: string;
  brief?: string;
  options?: Option[];
  assumptions?: string[];
  weights?: Record<string, Weight>;
  cards: Record<1 | 2 | 3, Record<string, Card>>;
  scores: Record<number, Record<string, OptionScore>>;
  rounds: number[];
  cruxes?: { question: string; sides: { position: string; seats: string[] }[] }[];
  pressure?: Record<string, string>;
  draft?: Draft;
  verdict?: Verdict;
};

export type RoastEvent =
  | { type: 'phase'; phase: string; label: string }
  | { type: 'setup'; title: string; seats: string[] }
  | { type: 'seat_start'; round: number; seat: string }
  | { type: 'seat_done'; round: number; seat: string }
  | { type: 'round_start'; round: number }
  | { type: 'round_done'; round: number }
  | { type: 'cruxes'; note: string }
  | { type: 'draft' }
  | { type: 'verdict' }
  | { type: 'error'; error: string };

export type CouncilSession = {
  id: string;
  prompt: string;
  mode: RoastMode;
  status: 'running' | 'done' | 'error';
  title: string;
  createdAt: string;
  updatedAt: string;
  phase: string;
  error: string | null;
  state: CouncilState;
  events: RoastEvent[];
  verdictMd: string;
  usage: Usage;
};

const chairSystem = (st: CouncilState) => {
  const seats = st.board.map((k) => seatByKey(k)).filter((s): s is Seat => Boolean(s));
  return `You are the Chair of a Roast Room council: ${seats.length} simulated advisors built from the public work of ${seats.map((x) => `${x.name} (${x.pillar.toLowerCase()})`).join(', ')}.
You never argue a side and never add your own pillar. You run the room, keep score, and write in plain English: short sentences, no em dashes, no hype, no tee-ups like "here's the thing", no filler. Seat keys (for key fields only): ${seats.map((x) => x.key).join(', ')}. Whenever you write a seat's name in prose or in a seat field, use its display name: ${seats.map((x) => x.short).join(', ')}.`;
};

function briefBlock(st: CouncilState) {
  const opts = (st.options ?? []).map((o) => `(${o.id}) ${o.label}`).join('\n');
  return `THE DECISION: ${st.decision}\n\nOPTIONS:\n${opts}\n\n${st.brief}\n\nAssumptions the Chair made (marked as assumed; challenge them if they matter):\n${(st.assumptions ?? []).map((a) => `- ${a}`).join('\n')}`;
}

const optLine = (st: CouncilState) => (st.options ?? []).map((o) => `${o.id} n/10`).join(' · ');

function round1Prompt(st: CouncilState, seat: Seat) {
  const w = st.weights?.[seat.key] ?? { weight: 1, reason: '' };
  return `ROAST ROOM COUNCIL, ROUND 1 OF 3: OPENING POSITION

You hold the ${seat.short.toUpperCase()} seat (${seat.pillar}).

THE BRIEF
${briefBlock(st)}

Your weight on this decision: ${w.weight}/3 (${w.reason}).

Answer in your seat's voice, first person, plain text, under 300 words, in exactly this shape:

SEAT: ${seat.short.toUpperCase()} (${seat.pillar})
STANCE: Strong yes | Yes | Conditional yes | No | Strong no   (on the option you recommend)
OPTION SCORES: ${optLine(st)}
PILLAR SCORE: n/10   (${seat.dimension}: the option you recommend, judged on your pillar alone)
CONFIDENCE: n/5
RUIN RISK: none | possible | likely
DOOR: one-way | two-way

THE CALL: one sentence, naming the option or a variant.
WHY:
1. argument, naming the framework or principle you used and its source id, e.g. (Value Equation, S014)
2. ...
3. ...
THE RISK I SEE: the single biggest thing that goes wrong.
WHAT WOULD CHANGE MY MIND: a concrete fact or number.
WHAT I'D DO THIS WEEK: one action.
QUESTION FOR THE FOUNDER: the one question you would ask before signing off.

Rules: argue from your pillar first. Use real numbers when the brief has them, and say which numbers you are assuming. Quote only verbatim lines from your brain, with the source id. Do not hedge to sound balanced; the Chair balances the council.`;
}

function cardsBlock(st: CouncilState, round: 1 | 2 | 3) {
  return st.seats
    .map((k) => `### ${seatByKey(k)?.short ?? k} (weight ${st.weights?.[k]?.weight ?? 1})\n${st.cards[round][k]?.text || '(no card)'}`)
    .join('\n\n');
}

function round2Prompt(st: CouncilState, seat: Seat) {
  const cr = (st.cruxes ?? [])
    .map(
      (c, i) =>
        `${i + 1}. ${c.question} (${c.sides.map((x) => `${x.position}: ${x.seats.map((k) => seatByKey(k)?.short || k).join(', ')}`).join('; ')})`,
    )
    .join('\n');
  const push = st.pressure?.[seat.key] ? `\nFor you specifically: ${st.pressure[seat.key]}\n` : '';
  return `ROAST ROOM COUNCIL, ROUND 2 OF 3: DEBATE

You hold the ${seat.short.toUpperCase()} seat.

THE BRIEF
${briefBlock(st)}

ROUND 1, EVERY SEAT'S CARD
${cardsBlock(st, 1)}

THE CRUXES THE CHAIR SEES
${cr}
${push}
Answer in your seat's voice, first person, plain text, under 280 words, in exactly this shape:

SEAT: ${seat.short.toUpperCase()}
I DISAGREE MOST WITH: [seat name]. Their argument, in one line, then your rebuttal using your frameworks.
I CONCEDE: the strongest point another seat made against you, and what it changes. "Nothing" only if you can say why their best point fails.
ON THE CRUXES: your answer to each crux, one or two lines each.
STANCE: ...
OPTION SCORES: ${optLine(st)}
PILLAR SCORE: n/10
CONFIDENCE: n/5
RUIN RISK: none | possible | likely
MOVED: no | yes, from X to Y, because ...
MY CONDITIONS FOR YES: up to three, concrete and checkable (a number, a date, a test result).

Rules: engage the actual arguments on the table. Move only for a better argument, never to be agreeable. If everyone agrees with you, attack the weakest part of your own case.`;
}

function round3Prompt(st: CouncilState, seat: Seat) {
  const d = st.draft;
  if (!d) return '';
  return `ROAST ROOM COUNCIL, ROUND 3 OF 3: VOTE ON THE DRAFT RESOLUTION

You hold the ${seat.short.toUpperCase()} seat.

THE BRIEF
${briefBlock(st)}

YOUR ROUND 2 CARD
${st.cards[2][seat.key]?.text || ''}

THE CHAIR'S DRAFT RESOLUTION
Recommendation: ${d.label} on option ${d.option}. ${d.recommendation}
Conditions:
${d.conditions.map((c) => `- ${c}`).join('\n')}
Next steps:
${d.next_steps.map((c) => `- ${c}`).join('\n')}
Cheapest test: ${d.cheapest_test}
Kill criteria: ${d.kill_criteria}

Answer in your seat's voice, first person, under 140 words, in exactly this shape:

SEAT: ${seat.short.toUpperCase()}
VOTE: Endorse | Endorse with amendment | Dissent
OPTION SCORES: ${optLine(st)}   (given the resolution's conditions)
FINAL SCORE: n/10   (your support for the draft resolution as written)
FINAL PILLAR SCORE: n/10
AMENDMENT OR DISSENT: one or two sentences. Blank if you endorse.
ONE LINE FOR THE FOUNDER: the thing from your pillar they must not forget.`;
}

export function optionScores(st: CouncilState, round: 1 | 2 | 3): Record<string, OptionScore> {
  const out: Record<string, OptionScore> = {};
  for (const o of st.options ?? []) {
    let num = 0;
    let den = 0;
    const parts: string[] = [];
    for (const k of st.seats) {
      const v = st.cards[round][k]?.parsed.optionScores[o.id];
      const w = st.weights?.[k]?.weight ?? 1;
      if (typeof v === 'number') {
        num += w * v;
        den += w;
        parts.push(`${w}x${v}`);
      }
    }
    out[o.id] = { score: den ? Math.round((num / den) * 10) / 10 : null, math: den ? `(${parts.join(' + ')}) / ${den}` : '' };
  }
  return out;
}

async function chairJson<T>(provider: ModelProvider, st: CouncilState, model: string, schemaName: string, schema: Record<string, unknown>, prompt: string, maxTokens: number): Promise<T> {
  const text = await provider.complete({
    model,
    system: chairSystem(st),
    prompt,
    maxTokens,
    jsonSchema: schema,
    schemaName,
    reasoning: 'medium',
  });
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  return JSON.parse(trimmed) as T;
}

async function chairSetup(provider: ModelProvider, st: CouncilState, model: string) {
  const schema = S.obj({
    title: S.str,
    decision: S.str,
    brief: S.str,
    options: S.arr(S.obj({ id: S.enum('A', 'B', 'C', 'D'), label: S.str })),
    assumptions: S.arr(S.str),
    weights: S.arr(S.obj({ seat: S.enum(...st.board), weight: S.int, reason: S.str })),
    quick_seats: S.arr(S.enum(...st.board)),
    seats: S.arr(S.enum(...st.board)),
  });
  return chairJson<{
    title: string;
    decision: string;
    brief: string;
    options: Option[];
    assumptions: string[];
    weights: { seat: string; weight: number; reason: string }[];
    quick_seats: string[];
    seats: string[];
  }>(
    provider,
    st,
    model,
    'chair_setup',
    schema,
    `A founder brought this to the council:

"""${st.prompt}"""

Set up the room.
- title: the decision in 3 to 7 words.
- decision: one line.
- options: 2 to 4 options with ids A, B, C (D only if truly needed). Always include "don't do it" or "keep doing what you do now", and the obvious smaller version if the founder brought one big idea.
- brief: under 200 words covering the business, resources, what success looks like, and the founder's lean, using only what the founder said. Do not invent facts.
- assumptions: any number or fact you had to assume to make the brief usable, each one line. Keep it to what matters.
- weights: one entry for every seat, weight 1 to 3 (3 = the decision lives in this pillar, 2 = materially affected, 1 = touched at the edges). Exactly one or two seats at 3. Reason in one line.
- quick_seats: the four seats for a quick council: the two highest-weight seats, the seat that guards the downside (money, capital, or risk) if it is not already in, and the seat most likely to disagree with the others.
- seats: ${st.pick ? 'the board for a full council, five to seven seats: every seat at weight 2 or 3, the seat that guards the downside, and the seat most likely to disagree. Leave out seats at weight 1 unless they are the downside or dissent seat.' : 'every seat (the board is fixed).'}`,
    8000,
  );
}

async function chairCruxes(provider: ModelProvider, st: CouncilState, model: string) {
  const schema = S.obj({
    cruxes: S.arr(S.obj({ question: S.str, sides: S.arr(S.obj({ position: S.str, seats: S.arr(S.enum(...st.board)) })) })),
    unanimous: S.bool,
    note: S.str,
    pressure: S.arr(S.obj({ seat: S.enum(...st.board), ask: S.str })),
  });
  return chairJson<{
    cruxes: { question: string; sides: { position: string; seats: string[] }[] }[];
    unanimous: boolean;
    note: string;
    pressure: { seat: string; ask: string }[];
  }>(
    provider,
    st,
    model,
    'chair_cruxes',
    schema,
    `${briefBlock(st)}

ROUND 1 CARDS
${cardsBlock(st, 1)}

Name the one to three cruxes: the underlying disagreements that explain why seats split (a fact, a number, or a value such as speed versus safety), with the seats on each side.
Unanimity check: if every seat's top option is the same and their scores for it sit within 1 point, set unanimous true, make the strongest unargued alternative a crux, and say which seats whose pillars are most at risk must argue it at full strength.
note: one or two plain sentences for the founder on what the room is fighting about.
pressure: for each seat that holds a minority view, or that the unanimity check names, one sentence telling it exactly which argument it must answer in Round 2. Leave others out.`,
    8000,
  );
}

async function chairDraft(provider: ModelProvider, st: CouncilState, model: string, interim: Record<string, OptionScore>) {
  const schema = S.obj({
    option: S.str,
    label: S.enum('GO', 'GO WITH CONDITIONS', 'RESHAPE', 'WAIT', "DON'T DO IT"),
    recommendation: S.str,
    conditions: S.arr(S.str),
    next_steps: S.arr(S.str),
    cheapest_test: S.str,
    kill_criteria: S.str,
  });
  return chairJson<Draft>(
    provider,
    st,
    model,
    'chair_draft',
    schema,
    `${briefBlock(st)}

ROUND 2 CARDS (the debate)
${cardsBlock(st, 2)}

Interim weighted option scores: ${JSON.stringify(Object.fromEntries(Object.entries(interim).map(([k, v]) => [k, v.score])))}
Band rule: 7.5+ GO, 6.0 to 7.4 GO WITH CONDITIONS, 4.5 to 5.9 RESHAPE, under 4.5 DON'T DO IT. Use WAIT when the top option is good but depends on a prerequisite not met yet. Overrides: any seat at RUIN RISK likely caps at RESHAPE until a mitigation it endorsed is in the conditions.

Write the draft resolution. Weigh arguments, not headcount: one seat with a decisive fact beats three with vibes. Merge duplicate conditions, keep each checkable (a number or a date), and where seats gave different numbers pick one and say whose. Next steps carry dates or day counts. recommendation is one or two sentences.`,
    8000,
  );
}

async function chairVerdict(provider: ModelProvider, st: CouncilState, model: string, finalScores: Record<string, OptionScore>, recommended: string) {
  const lastRound = st.rounds.at(-1) ?? 2;
  const schema = S.obj({
    label: S.enum('GO', 'GO WITH CONDITIONS', 'RESHAPE', 'WAIT', "DON'T DO IT"),
    call: S.str,
    override_note: S.str,
    why: S.arr(S.obj({ point: S.str, seat: S.str, framework: S.str })),
    fights: S.arr(S.obj({ crux: S.str, story: S.str })),
    minority: S.obj({ seat: S.str, quote: S.str, would_have_to_be_true: S.str }),
    amendments: S.arr(S.obj({ seat: S.str, amendment: S.str, adopted: S.bool, reason: S.str })),
    conditions: S.arr(S.str),
    next_steps: S.arr(S.obj({ when: S.str, action: S.str })),
    cheapest_test: S.str,
    kill_criteria: S.str,
    revisit: S.str,
  });
  return chairJson<Omit<Verdict, 'recommended' | 'scores' | 'spread' | 'confidence' | 'support' | 'votes' | 'ruinSeats' | 'capped' | 'disclaimer'>>(
    provider,
    st,
    model,
    'chair_verdict',
    schema,
    `${briefBlock(st)}

CRUXES: ${JSON.stringify(st.cruxes)}

ROUND 2 CARDS
${cardsBlock(st, 2)}

${lastRound === 3 ? `DRAFT RESOLUTION\n${JSON.stringify(st.draft)}\n\nROUND 3 VOTES\n${cardsBlock(st, 3)}` : '(Quick mode: Round 3 skipped.)'}

FINAL WEIGHTED OPTION SCORES (computed, do not change): ${JSON.stringify(Object.fromEntries(Object.entries(finalScores).map(([k, v]) => [k, v.score])))}
Recommended option by score: ${recommended}. Band for it: ${bandFor(finalScores[recommended]?.score ?? null)}.
Any seat at ruin risk likely: ${st.seats.filter((k) => st.cards[lastRound as 1 | 2 | 3][k]?.parsed.ruin === 'likely' || st.cards[2][k]?.parsed.ruin === 'likely').join(', ') || 'none'}.

Write the verdict for the founder.
- label: the band, or WAIT if the recommended option depends on an unmet prerequisite, or a cap from an override. If you change the band, say why in override_note; otherwise override_note is "".
- call: one or two sentences the founder can act on, naming the option.
- why: 3 to 5 arguments that carried the room, each tagged with the seat and the framework.
- fights: one entry per crux: who was on each side, who moved and why, how it resolved.
- minority: the strongest losing view; quote copies the seat's own words exactly from a card; would_have_to_be_true in one line. If unanimous, use the least-tested assumption instead.
- amendments: every Round 3 amendment, adopted or not, with the reason (empty in quick mode). Adopt when no seat objected or the argument went unanswered.
- conditions, next_steps (with when), cheapest_test, kill_criteria, revisit: final, merged, checkable.`,
    12000,
  );
}

export function finalNumbers(st: CouncilState) {
  const last = (st.rounds.at(-1) ?? 2) as 1 | 2 | 3;
  const finalScores = st.scores[last] || optionScores(st, last);
  const recommended = Object.entries(finalScores).sort((a, b) => (b[1].score ?? 0) - (a[1].score ?? 0))[0]?.[0] ?? st.options?.[0]?.id ?? 'A';
  const fv = st.seats.map((k) => st.cards[last][k]?.parsed.optionScores[recommended]).filter((v): v is number => typeof v === 'number');
  const confs = st.seats
    .map((k) => st.cards[2][k]?.parsed.confidence ?? st.cards[1][k]?.parsed.confidence)
    .filter((v): v is number => typeof v === 'number');
  const spreadF = fv.length ? Math.max(...fv) - Math.min(...fv) : 0;
  const confidence = confs.length ? Math.max(1, Math.min(10, Math.round((confs.reduce((a, b) => a + b, 0) / confs.length) * 2) - (spreadF >= 5 ? 1 : 0))) : null;
  const support =
    last === 3
      ? (() => {
          let n = 0;
          let d = 0;
          for (const k of st.seats) {
            const v = st.cards[3][k]?.parsed.finalScore;
            const w = st.weights?.[k]?.weight ?? 1;
            if (typeof v === 'number') {
              n += v * w;
              d += w;
            }
          }
          return d ? Math.round((n / d) * 10) / 10 : null;
        })()
      : null;
  const votes =
    last === 3
      ? st.seats.reduce<Record<string, number>>((acc, k) => {
          const v = st.cards[3][k]?.parsed.vote || 'endorse';
          acc[v] = (acc[v] || 0) + 1;
          return acc;
        }, {})
      : null;
  const ruinSeats = st.seats.filter((k) => st.cards[last][k]?.parsed.ruin === 'likely' || st.cards[2][k]?.parsed.ruin === 'likely');
  return { last, finalScores, recommended, spreadF, confidence, support, votes, ruinSeats };
}

export function verdictMarkdown(st: CouncilState, asked: string, mode: RoastMode): string {
  const v = st.verdict;
  if (!v) return '';
  const opt = (id: string) => st.options?.find((o) => o.id === id)?.label || id;
  const L: string[] = [];
  L.push(`# Roast Room: ${st.title ?? 'Council'}`, '', `${new Date().toISOString().slice(0, 10)} · Seats: ${st.seats.map((k) => seatByKey(k)?.short ?? k).join(', ')} · Rounds: ${st.rounds.length} · Mode: ${mode}`, '', `Asked: ${asked}`, '');
  L.push(`## Verdict: ${v.label} (Option ${v.recommended}: ${opt(v.recommended)})`, '', `The call: ${v.call}`, '');
  L.push(`Option scores: ${(st.options ?? []).map((o) => `${o.id} ${v.scores[o.id]?.score ?? '-'}`).join(' · ')}${v.support != null ? ` · Support for the resolution ${v.support}/10` : ''} · Confidence ${v.confidence ?? '-'}/10 · Spread ${v.spread}`);
  if (v.ruinSeats.length) L.push('', `Ruin risk likely: ${v.ruinSeats.map((k) => seatByKey(k)?.short ?? k).join(', ')}.`);
  if (v.override_note) L.push('', v.override_note);
  L.push('', 'Math: ' + (st.options ?? []).map((o) => `${o.id} ${v.scores[o.id]?.math} = ${v.scores[o.id]?.score}`).join(' · '));
  L.push('', '## Why the council landed here', '', ...v.why.map((w) => `- ${w.point} (${w.seat}, ${w.framework})`));
  L.push('', '## Where they fought', '', ...v.fights.map((f) => `- ${f.crux} ${f.story}`));
  L.push('', '## Minority report', '', `${v.minority.seat}: "${v.minority.quote}" For this to be right: ${v.minority.would_have_to_be_true}`);
  if (v.amendments?.length) L.push('', '## Amendments', '', ...v.amendments.map((a) => `- ${a.seat}: ${a.amendment} ${a.adopted ? 'Adopted' : 'Not adopted'}: ${a.reason}`));
  L.push('', '## Conditions', '', ...v.conditions.map((c, i) => `${i + 1}. ${c}`));
  L.push('', '## What to do next', '', ...v.next_steps.map((n) => `- ${n.when}: ${n.action}`));
  L.push('', `Cheapest test: ${v.cheapest_test}`, `Kill criteria: ${v.kill_criteria}`, `Revisit: ${v.revisit}`, '', '---', DISCLAIMER, '');
  return L.join('\n');
}

export async function executeCouncil(session: CouncilSession, provider: ModelProvider, models: { seat: string; chair: string }, onUpdate: () => void): Promise<void> {
  const emit = (ev: RoastEvent) => {
    session.events.push(ev);
    if (ev.type === 'phase') session.phase = ev.label;
    session.updatedAt = new Date().toISOString();
    onUpdate();
  };

  allSeats();
  const pick = boardMode() !== 'default';
  const st: CouncilState = {
    prompt: session.prompt,
    mode: session.mode,
    pick,
    board: pick ? allSeats().map((s) => s.key) : defaultBoard(),
    seats: [],
    cards: { 1: {}, 2: {}, 3: {} },
    scores: {},
    rounds: [],
  };
  session.state = st;
  if (!st.board.length) throw new Error('The roster has no advisors.');

  emit({ type: 'phase', phase: 'setup', label: 'The Chair is reading your question' });
  const setup = await chairSetup(provider, st, models.chair);
  st.title = setup.title;
  st.decision = setup.decision;
  st.brief = setup.brief;
  st.options = setup.options;
  st.assumptions = setup.assumptions;
  session.title = setup.title || session.prompt.slice(0, 80);
  st.weights = Object.fromEntries(st.board.map((k) => [k, { weight: 1, reason: '' }]));
  for (const w of setup.weights ?? []) {
    if (st.weights[w.seat]) st.weights[w.seat] = { weight: Math.max(1, Math.min(3, w.weight)), reason: w.reason };
  }
  const picked = [...new Set(setup.seats || [])].filter((k) => st.board.includes(k)).slice(0, 9);
  const full = pick && picked.length >= 3 ? picked : st.board.slice(0, 9);
  st.seats = session.mode === 'quick' ? [...new Set(setup.quick_seats)].filter((k) => st.board.includes(k)).slice(0, 4) : full;
  if (session.mode === 'quick' && st.seats.length < 4) {
    for (const k of full) if (st.seats.length < 4 && !st.seats.includes(k)) st.seats.push(k);
  }
  if (!st.seats.length) st.seats = defaultBoard().slice(0, session.mode === 'quick' ? 4 : 7);
  st.board = st.seats.slice();
  emit({ type: 'setup', title: st.title ?? '', seats: st.seats });

  const runSeat = async (round: 1 | 2 | 3, key: string, prompt: string) => {
    const seat = seatByKey(key);
    if (!seat) throw new Error(`unknown seat: ${key}`);
    emit({ type: 'seat_start', round, seat: key });
    const text = await provider.complete({
      model: models.seat,
      system: systemFor(key),
      prompt,
      maxTokens: 8000,
      reasoning: 'low',
    });
    const parsed = parseCard(text, (st.options ?? []).map((o) => o.id));
    st.cards[round][key] = { text, parsed, quotes: checkQuotes(key, text) };
    emit({ type: 'seat_done', round, seat: key });
  };

  const roundAll = async (round: 1 | 2 | 3, promptFn: (st: CouncilState, seat: Seat) => string) => {
    emit({ type: 'round_start', round });
    await Promise.all(
      st.seats.map(async (k) => {
        const seat = seatByKey(k);
        if (!seat) return;
        await runSeat(round, k, promptFn(st, seat));
      }),
    );
    st.scores[round] = optionScores(st, round);
    emit({ type: 'round_done', round });
  };

  emit({ type: 'phase', phase: 'round1', label: 'Round 1: opening positions' });
  st.rounds.push(1);
  await roundAll(1, round1Prompt);

  emit({ type: 'phase', phase: 'cruxes', label: 'The Chair is finding the fault lines' });
  const cx = await chairCruxes(provider, st, models.chair);
  st.cruxes = cx.cruxes;
  st.pressure = Object.fromEntries((cx.pressure || []).map((p) => [p.seat, p.ask]));
  emit({ type: 'cruxes', note: cx.note });

  emit({ type: 'phase', phase: 'round2', label: 'Round 2: the debate' });
  st.rounds.push(2);
  await roundAll(2, round2Prompt);

  const s2 = st.scores[2];
  const top2 = Object.entries(s2).sort((a, b) => (b[1].score ?? 0) - (a[1].score ?? 0))[0]?.[0];
  const vals = top2 ? st.seats.map((k) => st.cards[2][k]?.parsed.optionScores[top2]).filter((v): v is number => typeof v === 'number') : [];
  const spread = vals.length ? Math.max(...vals) - Math.min(...vals) : 0;
  const ruin = st.seats.some((k) => st.cards[2][k]?.parsed.ruin === 'likely');
  const skip3 = session.mode === 'quick' && spread <= 3 && !ruin;

  if (!skip3) {
    emit({ type: 'phase', phase: 'draft', label: 'The Chair is drafting a resolution' });
    st.draft = await chairDraft(provider, st, models.chair, s2);
    emit({ type: 'draft' });
    emit({ type: 'phase', phase: 'round3', label: 'Round 3: the vote' });
    st.rounds.push(3);
    await roundAll(3, round3Prompt);
  } else {
    emit({ type: 'phase', phase: 'skip3', label: 'Quick mode: the room already agrees and nobody flagged ruin, so the vote round is skipped' });
  }

  const numbers = finalNumbers(st);
  emit({ type: 'phase', phase: 'verdict', label: 'The Chair is writing the verdict' });
  const v = await chairVerdict(provider, st, models.chair, numbers.finalScores, numbers.recommended);
  const cap = applyRuinCap(v.label, numbers.ruinSeats.length > 0);
  st.verdict = {
    ...v,
    label: cap.label,
    override_note: cap.capped ? [RUIN_CAP_NOTE, v.override_note].filter(Boolean).join(' ') : v.override_note,
    recommended: numbers.recommended,
    scores: numbers.finalScores,
    spread: numbers.spreadF,
    confidence: numbers.confidence,
    support: numbers.support,
    votes: numbers.votes,
    ruinSeats: numbers.ruinSeats,
    capped: cap.capped,
    disclaimer: DISCLAIMER,
  };
  session.verdictMd = verdictMarkdown(st, session.prompt, session.mode);
  session.status = 'done';
  session.phase = 'Verdict';
  emit({ type: 'verdict' });
}
