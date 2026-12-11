import { describe, expect, test, vi } from 'vitest';
import { estimateCalls } from '@/lib/roast-room/estimate';
import { MISSING_KEY_MESSAGE } from '@/lib/roast-room/key';
import { OPENAI_CHAIR_MODEL, OPENAI_SEAT_MODEL } from '@/lib/roast-room/models';
import { createOpenAIProvider, createProvider, textFromResponse } from '@/lib/roast-room/provider';
import { applyRuinCap } from '@/lib/roast-room/scoring';
import { parseCard, systemFor } from '@/lib/roast-room/seats';
import { verdictPdf } from '@/lib/roast-room/pdf';

const KEY = 'sk-roast-test-key-9f3a';

function ok(text: string, status = 200) {
  return new Response(JSON.stringify({ output_text: text, usage: { input_tokens: 3, output_tokens: 5 } }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('OpenAI adapter', () => {
  test('posts to the Responses API with the seat model, a strict schema, and the key only in the header', async () => {
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => ok('{"ok":true}'));
    const usage = { calls: 0, input: 0, output: 0 };
    const provider = createOpenAIProvider({ apiKey: KEY, fetchImpl: fetchImpl as unknown as typeof fetch, usage });
    const schema = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false };
    const text = await provider.complete({
      model: OPENAI_SEAT_MODEL,
      system: 'You are a seat.',
      prompt: 'Score it.',
      maxTokens: 800,
      jsonSchema: schema,
      schemaName: 'chair_setup',
      reasoning: 'low',
    });
    expect(text).toBe('{"ok":true}');
    expect(usage).toEqual({ calls: 1, input: 3, output: 5 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/responses');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe(OPENAI_SEAT_MODEL);
    expect(body.max_output_tokens).toBe(800);
    expect(body.reasoning).toEqual({ effort: 'low' });
    expect(body.input).toEqual([
      { role: 'developer', content: 'You are a seat.' },
      { role: 'user', content: 'Score it.' },
    ]);
    expect(body.text.format).toMatchObject({ type: 'json_schema', name: 'chair_setup', strict: true, schema });
    expect(JSON.stringify(body)).not.toContain(KEY);
  });

  test('a 401 body that echoes the key is redacted, and an empty body throws', async () => {
    const denied = vi.fn(async () => new Response(`invalid api key ${KEY}`, { status: 401 }));
    const provider = createOpenAIProvider({ apiKey: KEY, fetchImpl: denied as unknown as typeof fetch });
    await expect(provider.complete({ model: OPENAI_CHAIR_MODEL, system: 's', prompt: 'p', maxTokens: 10 })).rejects.toThrow(/\[redacted\]/);
    await expect(provider.complete({ model: OPENAI_CHAIR_MODEL, system: 's', prompt: 'p', maxTokens: 10 })).rejects.not.toThrow(new RegExp(KEY));

    const empty = createOpenAIProvider({
      apiKey: KEY,
      fetchImpl: (async () => ok('   ')) as unknown as typeof fetch,
    });
    await expect(empty.complete({ model: OPENAI_SEAT_MODEL, system: 's', prompt: 'p', maxTokens: 10 })).rejects.toThrow(/empty response/);
  });

  test('Anthropic and Ollama are unwired, and a missing key is the setup message', async () => {
    await expect(createProvider('anthropic').complete({ model: 'x', system: 's', prompt: 'p', maxTokens: 10 })).rejects.toThrow(/Anthropic is not available yet/);
    await expect(createProvider('ollama').complete({ model: 'x', system: 's', prompt: 'p', maxTokens: 10 })).rejects.toThrow(/Ollama is not available yet/);
    expect(() => createProvider('openai', { apiKey: '  ' })).toThrow(MISSING_KEY_MESSAGE);
  });

  test('reads output_text and nested output blocks', () => {
    expect(textFromResponse({ output_text: 'hi' })).toBe('hi');
    expect(textFromResponse({ output: [{ content: [{ type: 'output_text', text: 'from-block' }] }] })).toBe('from-block');
  });
});

describe('council pieces the adapter sits on', () => {
  test('a seat system prompt is the agent plus the brain, with frontmatter removed', () => {
    const system = systemFor('bezos');
    expect(system).toContain('Is this the right bet');
    expect(system).toContain('chief slowdown officer');
    expect(system).toContain('brains/jeff-bezos/principles.md');
    expect(system).not.toContain('maxTurns');
  });

  test('call estimates match the upstream footprint', () => {
    expect(estimateCalls('full')).toMatchObject({ calls: 25, min: 19, max: 31 });
    expect(estimateCalls('quick')).toMatchObject({ calls: 11, min: 11, max: 16 });
  });

  test('cards parse scores, and a likely ruin flag caps GO at RESHAPE', () => {
    const card = parseCard(
      'STANCE: Yes\nOPTION SCORES: A 8/10 · B 6/10 · C 4/10\nCONFIDENCE: 4/5\nRUIN RISK: likely\nTHE CALL: Ship it.',
      ['A', 'B', 'C'],
    );
    expect(card.optionScores).toEqual({ A: 8, B: 6, C: 4 });
    expect(card.confidence).toBe(4);
    expect(card.ruin).toBe('likely');
    expect(applyRuinCap('GO', true)).toEqual({ label: 'RESHAPE', capped: true });
    expect(applyRuinCap('GO', false).capped).toBe(false);
  });

  test('the verdict export is a PDF', () => {
    const pdf = verdictPdf('# Roast Room\n\nVerdict: GO');
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.toString()).toContain('Verdict: GO');
    expect(pdf.toString()).toContain('%%EOF');
  });
});
