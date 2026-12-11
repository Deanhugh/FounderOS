import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MISSING_KEY_MESSAGE } from '@/lib/roast-room/key';
import { OPENAI_CHAIR_MODEL, OPENAI_SEAT_MODEL } from '@/lib/roast-room/models';
import type { ModelProvider } from '@/lib/roast-room/provider';
import { setRoastProviderForTests } from '@/lib/roast-room/runner';

const KEY = 'sk-roast-visible-should-not-leak';

let GET: (req: Request) => Promise<Response>;
let POST: (req: Request) => Promise<Response>;

beforeAll(async () => {
  process.env.GLADOS_DB = path.join(mkdtempSync(path.join(tmpdir(), 'glados-roast-')), 'test.db');
  process.env.OPENAI_API_KEY = '';
  const mod = await import('@/app/api/roast-room/route');
  GET = mod.GET;
  POST = mod.POST;
});

afterEach(() => {
  setRoastProviderForTests(null);
  process.env.OPENAI_API_KEY = '';
});

function card(ruin: 'none' | 'likely', round3: boolean) {
  const vote = round3
    ? 'VOTE: Endorse\nFINAL SCORE: 8/10\nFINAL PILLAR SCORE: 8/10\nAMENDMENT OR DISSENT:\nONE LINE FOR THE FOUNDER: keep the door two-way\n'
    : 'STANCE: Yes\nTHE CALL: Ship the paid plan.\n';
  return `${vote}OPTION SCORES: A 8/10 · B 6/10 · C 4/10\nPILLAR SCORE: 8/10\nCONFIDENCE: 4/5\nRUIN RISK: ${ruin}\n`;
}

function provider(ruin: 'none' | 'likely', label: string): ModelProvider & { calls: { model: string; prompt: string }[] } {
  const calls: { model: string; prompt: string }[] = [];
  return {
    id: 'openai',
    calls,
    async complete(args) {
      calls.push({ model: args.model, prompt: args.prompt });
      const p = args.prompt;
      if (p.includes('Set up the room')) {
        return JSON.stringify({
          title: 'Ship the paid plan',
          decision: 'Whether to charge for the new offer.',
          brief: 'A founder wants to charge. Cash is tight. Success is ten paying customers.',
          options: [
            { id: 'A', label: 'Ship the paid plan' },
            { id: 'B', label: 'Ship a smaller pilot' },
            { id: 'C', label: "Don't do it" },
          ],
          assumptions: ['The founder can spare two weeks.'],
          weights: [
            { seat: 'hormozi', weight: 3, reason: 'The offer is the decision.' },
            { seat: 'buffett', weight: 2, reason: 'Cash is the constraint.' },
          ],
          quick_seats: ['hormozi', 'buffett', 'bezos', 'graham'],
          seats: ['hormozi', 'buffett', 'bezos', 'graham'],
        });
      }
      if (p.includes('Name the one to three cruxes')) {
        return JSON.stringify({
          cruxes: [{ question: 'Is the cash floor real?', sides: [{ position: 'yes', seats: ['buffett'] }, { position: 'no', seats: ['hormozi'] }] }],
          unanimous: false,
          note: 'The room is split on cash.',
          pressure: [{ seat: 'buffett', ask: 'Answer the cash floor.' }],
        });
      }
      if (p.includes('Write the draft resolution')) {
        return JSON.stringify({
          option: 'A',
          label: 'GO',
          recommendation: 'Ship the paid plan.',
          conditions: ['A price is set before launch.'],
          next_steps: ['Write the offer this week.'],
          cheapest_test: 'Ten sales conversations.',
          kill_criteria: 'No paid yes in 14 days.',
        });
      }
      if (p.includes('Write the verdict')) {
        return JSON.stringify({
          label,
          call: 'Ship the paid plan.',
          override_note: '',
          why: [{ point: 'The offer is the decision.', seat: 'Hormozi', framework: 'value equation' }],
          fights: [{ crux: 'cash', story: 'Buffett held the floor and the room priced a pilot first.' }],
          minority: { seat: 'Buffett', quote: 'cash first', would_have_to_be_true: 'the cash floor holds' },
          amendments: [],
          conditions: ['A price is set before launch.'],
          next_steps: [{ when: 'this week', action: 'write the offer' }],
          cheapest_test: 'Ten sales conversations.',
          kill_criteria: 'No paid yes in 14 days.',
          revisit: 'in 30 days',
        });
      }
      if (p.includes('ROUND 3 OF 3')) return card(ruin, true);
      if (p.includes('ROUND 2 OF 3') || p.includes('ROUND 1 OF 3')) return card(ruin, false);
      throw new Error(`unexpected prompt: ${p.slice(0, 80)}`);
    },
  };
}

async function waitDone(id: string) {
  for (let i = 0; i < 40; i++) {
    const res = await GET(new Request(`http://localhost/api/roast-room?id=${id}`));
    const body = await res.json();
    if (body.session && body.session.status !== 'running') return body;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error('council did not finish');
}

describe('roast room API', () => {
  test('GET without a key names the setup page, lists 12 seats, and does not start a council', async () => {
    const res = await GET(new Request('http://localhost/api/roast-room'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.configured).toBe(false);
    expect(body.message).toBe(MISSING_KEY_MESSAGE);
    expect(body.seats).toHaveLength(12);
    expect(body.estimate.full.calls).toBe(25);
    expect(body.sessions).toEqual([]);
    expect(JSON.stringify(body)).not.toContain('sk-');
  });

  test('POST without a key is refused with the setup message', async () => {
    const res = await POST(new Request('http://localhost/api/roast-room', {
      method: 'POST',
      body: JSON.stringify({ action: 'run', prompt: 'Should we charge for this offer next month?', mode: 'full' }),
    }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: MISSING_KEY_MESSAGE });
  });

  test('a mocked council finishes, reopens, and scores the verdict', async () => {
    const mock = provider('none', 'GO');
    setRoastProviderForTests(mock);
    const res = await POST(new Request('http://localhost/api/roast-room', {
      method: 'POST',
      body: JSON.stringify({ action: 'run', prompt: 'Should we charge for this offer next month?', mode: 'full' }),
    }));
    expect(res.status).toBe(200);
    const started = await res.json();
    expect(started.status).toBe('running');
    expect(started.estimate.calls).toBe(25);
    const done = await waitDone(started.id);
    expect(done.session.status).toBe('done');
    expect(done.session.state.verdict.label).toBe('GO');
    expect(done.session.state.verdict.confidence).toBe(8);
    expect(done.session.state.verdict.scores.A.score).toBe(8);
    expect(done.session.state.seats).toEqual(['hormozi', 'buffett', 'bezos', 'graham']);
    expect(mock.calls.filter((c) => c.model === OPENAI_CHAIR_MODEL).length).toBe(4);
    expect(mock.calls.filter((c) => c.model === OPENAI_SEAT_MODEL).length).toBe(12);
    const again = await GET(new Request(`http://localhost/api/roast-room?id=${started.id}`));
    expect((await again.json()).session.state.verdict.call).toBe('Ship the paid plan.');
  });

  test('a likely ruin flag stores GO as RESHAPE', async () => {
    setRoastProviderForTests(provider('likely', 'GO'));
    const res = await POST(new Request('http://localhost/api/roast-room', {
      method: 'POST',
      body: JSON.stringify({ action: 'run', prompt: 'Should we spend the whole reserve on this launch?', mode: 'full' }),
    }));
    const started = await res.json();
    const done = await waitDone(started.id);
    expect(done.session.status).toBe('done');
    expect(done.session.state.verdict.label).toBe('RESHAPE');
    expect(done.session.state.verdict.capped).toBe(true);
    expect(done.session.state.verdict.override_note).toMatch(/Ruin cap/);
    expect(done.session.verdictMd).toMatch(/RESHAPE/);
  });

  test('settings save the two model ids', async () => {
    const res = await POST(new Request('http://localhost/api/roast-room', {
      method: 'POST',
      body: JSON.stringify({ action: 'settings', seatModel: 'gpt-6.2-sol', chairModel: 'gpt-6.2-astra' }),
    }));
    expect(res.status).toBe(200);
    const saved = await res.json();
    expect(saved.settings).toEqual({ seatModel: 'gpt-6.2-sol', chairModel: 'gpt-6.2-astra' });
    const page = await (await GET(new Request('http://localhost/api/roast-room'))).json();
    expect(page.settings.seatModel).toBe('gpt-6.2-sol');
    expect(page.settings.chairModel).toBe('gpt-6.2-astra');
  });

  test('the verdict PDF downloads, and a configured GET does not echo the key', async () => {
    setRoastProviderForTests(provider('none', 'GO'));
    const started = await (await POST(new Request('http://localhost/api/roast-room', {
      method: 'POST',
      body: JSON.stringify({ action: 'run', prompt: 'Should we keep the current price for one more quarter?', mode: 'full' }),
    }))).json();
    const done = await waitDone(started.id);
    expect(done.session.status).toBe('done');
    const pdf = await GET(new Request(`http://localhost/api/roast-room?id=${started.id}&format=pdf`));
    expect(pdf.headers.get('content-type')).toContain('application/pdf');
    const bytes = Buffer.from(await pdf.arrayBuffer());
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');

    process.env.OPENAI_API_KEY = KEY;
    const page = await (await GET(new Request('http://localhost/api/roast-room'))).json();
    expect(page.configured).toBe(true);
    expect(page.message).toBeNull();
    expect(JSON.stringify(page)).not.toContain(KEY);
  });
});
