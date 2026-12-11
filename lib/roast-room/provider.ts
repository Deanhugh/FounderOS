/**
 * Model adapter for the council.
 *
 * OpenAI is the only provider that runs. Anthropic and Ollama implement the
 * same interface so a later change is a new `complete()`, not a rewrite of
 * the council. Calls go to the Responses API, which is what the current
 * GPT-6.2 model pages document (Chat Completions is also listed there; this
 * client uses Responses because structured output and reasoning effort live
 * on it).
 *
 * Ported from Roast Room's app/lib/anthropic.mjs (MIT, AI Automation Society).
 */
import { MISSING_KEY_MESSAGE, redactKey } from '@/lib/roast-room/key';

export type ProviderId = 'openai' | 'anthropic' | 'ollama';

export type Usage = { calls: number; input: number; output: number };

export function emptyUsage(): Usage {
  return { calls: 0, input: 0, output: 0 };
}

export type CompleteArgs = {
  model: string;
  system: string;
  prompt: string;
  maxTokens: number;
  /** When set, the call must return JSON matching this schema. */
  jsonSchema?: Record<string, unknown>;
  schemaName?: string;
  /** Ignored by providers that have no reasoning control. Astra rejects `none`. */
  reasoning?: 'low' | 'medium' | 'high';
};

export interface ModelProvider {
  readonly id: ProviderId;
  complete(args: CompleteArgs): Promise<string>;
}

const RETRY = new Set([429, 500, 502, 503]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function textFromResponse(body: unknown): string {
  if (!body || typeof body !== 'object') return '';
  const record = body as { output_text?: unknown; output?: unknown };
  if (typeof record.output_text === 'string' && record.output_text.trim()) return record.output_text;
  if (!Array.isArray(record.output)) return '';
  const parts: string[] = [];
  for (const item of record.output) {
    if (!item || typeof item !== 'object') continue;
    const content = (item as { content?: unknown }).content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (!block || typeof block !== 'object') continue;
      const piece = block as { type?: string; text?: string };
      if ((piece.type === 'output_text' || piece.type === 'text') && typeof piece.text === 'string') parts.push(piece.text);
    }
  }
  return parts.join('');
}

export function usageFromResponse(body: unknown): { input: number; output: number } {
  if (!body || typeof body !== 'object') return { input: 0, output: 0 };
  const usage = (body as { usage?: { input_tokens?: number; output_tokens?: number } }).usage;
  return { input: usage?.input_tokens ?? 0, output: usage?.output_tokens ?? 0 };
}

function unwired(id: 'anthropic' | 'ollama', label: string): ModelProvider {
  return {
    id,
    async complete() {
      throw new Error(`${label} is not available yet. Roast Room runs on OpenAI.`);
    },
  };
}

export function createOpenAIProvider(opts: {
  apiKey: string;
  fetchImpl?: typeof fetch;
  usage?: Usage;
  endpoint?: string;
}): ModelProvider {
  const key = opts.apiKey.trim();
  if (!key) throw new Error(MISSING_KEY_MESSAGE);
  const fetchImpl = opts.fetchImpl ?? fetch;
  const usage = opts.usage ?? emptyUsage();
  const endpoint = opts.endpoint ?? 'https://api.openai.com/v1/responses';

  return {
    id: 'openai',
    async complete(args) {
      const body: Record<string, unknown> = {
        model: args.model,
        input: [
          { role: 'developer', content: args.system },
          { role: 'user', content: args.prompt },
        ],
        max_output_tokens: args.maxTokens,
        reasoning: { effort: args.reasoning ?? 'low' },
      };
      if (args.jsonSchema) {
        body.text = {
          format: {
            type: 'json_schema',
            name: args.schemaName ?? 'council',
            strict: true,
            schema: args.jsonSchema,
          },
        };
      }

      let last = 'OpenAI request failed';
      for (let attempt = 0; attempt < 4; attempt++) {
        const res = await fetchImpl(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
        const raw = await res.text();
        if (RETRY.has(res.status)) {
          last = redactKey(`OpenAI ${res.status}: ${raw.slice(0, 300)}`, key);
          await sleep(Math.min(8000, 400 * 2 ** attempt));
          continue;
        }
        if (!res.ok) throw new Error(redactKey(`OpenAI ${res.status}: ${raw.slice(0, 300)}`, key));
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          throw new Error('OpenAI returned a response that was not JSON');
        }
        const text = textFromResponse(parsed);
        if (!text.trim()) throw new Error('OpenAI returned an empty response');
        const spent = usageFromResponse(parsed);
        usage.calls += 1;
        usage.input += spent.input;
        usage.output += spent.output;
        return text;
      }
      throw new Error(last);
    },
  };
}

export function createProvider(
  id: ProviderId,
  opts: { apiKey?: string; fetchImpl?: typeof fetch; usage?: Usage; endpoint?: string } = {},
): ModelProvider {
  if (id === 'anthropic') return unwired('anthropic', 'Anthropic');
  if (id === 'ollama') return unwired('ollama', 'Ollama');
  if (!opts.apiKey?.trim()) throw new Error(MISSING_KEY_MESSAGE);
  return createOpenAIProvider({ apiKey: opts.apiKey, fetchImpl: opts.fetchImpl, usage: opts.usage, endpoint: opts.endpoint });
}
