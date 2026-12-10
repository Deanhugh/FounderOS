/**
 * LLM connector — backs agent & Wizard chat.
 *
 * `gateway` (the default) calls the Vercel AI Gateway with a `"provider/model"`
 * string. `openai` calls OpenAI directly via `@ai-sdk/openai` (`OPENAI_API_KEY`,
 * `LLM_MODEL`, default `gpt-4o`). `stub` (LLM_PROVIDER=stub) is deterministic
 * and makes NO network call, so the agent-chat stack is testable offline.
 * Status stays honest: the chosen provider with no key is not_configured,
 * never a fake "connected".
 */
import { z } from 'zod';
import { CRED_FILES, resolveCred } from '@/lib/creds';
import type { ConnectorStatus } from '@/lib/connectors/types';

export type LlmRole = 'system' | 'user' | 'assistant' | 'tool';
export type LlmMessage = { role: LlmRole; content: string };

export type LlmToolSpec = {
  name: string;
  description: string;
  parameters: z.ZodTypeAny;
  execute: (args: Record<string, unknown>) => Promise<unknown>;
};

export type LlmToolCall = { name: string; args: unknown; result: unknown };

export type LlmChatRequest = {
  system?: string;
  messages: LlmMessage[];
  tools?: LlmToolSpec[];
  model?: string;
};

export type LlmChatResult = { text: string; toolCalls: LlmToolCall[] };

export interface LlmProvider {
  name: string;
  chat(req: LlmChatRequest): Promise<LlmChatResult>;
}

const GATEWAY_KEY = 'AI_GATEWAY_API_KEY';
const OPENAI_KEY = 'OPENAI_API_KEY';
/** Gateway model id when LLM_MODEL is unset. */
export const GATEWAY_DEFAULT_MODEL = 'anthropic/claude-sonnet-5';
/** OpenAI model id when LLM_PROVIDER=openai and LLM_MODEL is unset. */
export const OPENAI_DEFAULT_MODEL = 'gpt-4o';
const DEFAULT_MODEL = process.env.LLM_MODEL?.trim() || GATEWAY_DEFAULT_MODEL;
/** The gateway model an agent with no stored model id runs on (the failover select's default, F9). */
export const LLM_DEFAULT_MODEL = DEFAULT_MODEL;

export type LlmProviderName = 'gateway' | 'openai' | 'stub';

/** gateway unless LLM_PROVIDER is exactly `openai` or `stub`. */
export function llmProviderName(env: Record<string, string | undefined> = process.env): LlmProviderName {
  const name = (env.LLM_PROVIDER ?? 'gateway').trim().toLowerCase();
  if (name === 'stub' || name === 'openai') return name;
  return 'gateway';
}

/** Model id for the active provider. OpenAI ignores a blank LLM_MODEL and uses gpt-4o. A leading `openai/` is stripped. */
export function llmModelId(provider: LlmProviderName = llmProviderName(), env: Record<string, string | undefined> = process.env): string {
  const set = env.LLM_MODEL?.trim() || '';
  if (provider === 'openai') {
    if (!set) return OPENAI_DEFAULT_MODEL;
    return set.startsWith('openai/') ? set.slice('openai/'.length) : set;
  }
  return set || GATEWAY_DEFAULT_MODEL;
}

/** process.env first (Next auto-loads .env.local), then the operator's cred files. */
function resolveGatewayKey(): string | undefined {
  return resolveCred(GATEWAY_KEY, [CRED_FILES.agentsEnv, CRED_FILES.socialMedia]);
}

function resolveOpenAIKey(): string | undefined {
  return resolveCred(OPENAI_KEY, [CRED_FILES.agentsEnv, CRED_FILES.socialMedia]);
}

/** Stub trigger: a user message containing `use-tool:<name>` fires that tool. */
const STUB_TRIGGER = /use-tool:(\S+)/;

export const stubLlmProvider: LlmProvider = {
  name: 'stub',
  async chat(req) {
    const lastUser = [...req.messages].reverse().find((m) => m.role === 'user');
    const text = lastUser ? `stub-reply: ${lastUser.content}` : 'stub-reply';
    const toolCalls: LlmToolCall[] = [];
    const trigger = lastUser?.content.match(STUB_TRIGGER);
    if (trigger && req.tools) {
      const spec = req.tools.find((t) => t.name === trigger[1]);
      if (spec) {
        const args: Record<string, unknown> = {};
        const result = await spec.execute(args);
        toolCalls.push({ name: spec.name, args, result });
      }
    }
    return { text, toolCalls };
  },
};

export function createGatewayProvider(model: string = llmModelId('gateway')): LlmProvider {
  return {
    name: 'gateway',
    async chat(req) {
      // Fail fast with an honest message instead of letting the SDK hang —
      // and hydrate process.env from the operator's cred files so a key that
      // exists outside .env.local still works.
      const key = resolveGatewayKey();
      if (!key) {
        throw new Error('AI_GATEWAY_API_KEY is not set — add it to .env.local to enable agent chat.');
      }
      if (!process.env.AI_GATEWAY_API_KEY) process.env.AI_GATEWAY_API_KEY = key;
      const { generateText, tool, stepCountIs, gateway } = await import('ai');
      const tools = Object.fromEntries(
        (req.tools ?? []).map((t) => [
          t.name,
          tool({ description: t.description, inputSchema: t.parameters, execute: t.execute }),
        ]),
      );
      const messages = req.messages
        .filter((m) => m.role !== 'tool')
        .map((m) => ({ role: m.role as 'system' | 'user' | 'assistant', content: m.content }));

      const result = await generateText({
        model: gateway(req.model ?? model),
        system: req.system,
        messages,
        tools: req.tools?.length ? tools : undefined,
        stopWhen: stepCountIs(6),
      });

      const toolCalls: LlmToolCall[] = [];
      for (const step of result.steps ?? []) {
        const calls = step.toolCalls ?? [];
        const results = step.toolResults ?? [];
        for (const c of calls) {
          // Match the result to its call by id — a failed/missing tool result
          // can leave `toolResults` shorter than `toolCalls`, so positional
          // alignment would attach the wrong output to every later call.
          const hit = results.find((r) => r.toolCallId === c.toolCallId);
          toolCalls.push({ name: c.toolName, args: c.input, result: hit?.output });
        }
      }
      return { text: result.text, toolCalls };
    },
  };
}

export function createOpenAIProvider(model: string = llmModelId('openai')): LlmProvider {
  return {
    name: 'openai',
    async chat(req) {
      const key = resolveOpenAIKey();
      if (!key) {
        throw new Error('OPENAI_API_KEY is not set — add it to .env.local to use LLM_PROVIDER=openai.');
      }
      const { generateText, tool, stepCountIs } = await import('ai');
      const { createOpenAI } = await import('@ai-sdk/openai');
      const openai = createOpenAI({ apiKey: key });
      const tools = Object.fromEntries(
        (req.tools ?? []).map((t) => [
          t.name,
          tool({ description: t.description, inputSchema: t.parameters, execute: t.execute }),
        ]),
      );
      const messages = req.messages
        .filter((m) => m.role !== 'tool')
        .map((m) => ({ role: m.role as 'system' | 'user' | 'assistant', content: m.content }));

      const result = await generateText({
        model: openai.chat(req.model ?? model),
        system: req.system,
        messages,
        tools: req.tools?.length ? tools : undefined,
        stopWhen: stepCountIs(6),
      });

      const toolCalls: LlmToolCall[] = [];
      for (const step of result.steps ?? []) {
        const calls = step.toolCalls ?? [];
        const results = step.toolResults ?? [];
        for (const c of calls) {
          const hit = results.find((r) => r.toolCallId === c.toolCallId);
          toolCalls.push({ name: c.toolName, args: c.input, result: hit?.output });
        }
      }
      return { text: result.text, toolCalls };
    },
  };
}

export function getLlmProvider(): LlmProvider {
  const name = llmProviderName();
  if (name === 'stub') return stubLlmProvider;
  if (name === 'openai') return createOpenAIProvider();
  return createGatewayProvider();
}

export function chat(req: LlmChatRequest): Promise<LlmChatResult> {
  return getLlmProvider().chat(req);
}

export async function llmStatus(): Promise<ConnectorStatus> {
  const provider = llmProviderName();
  if (provider === 'stub') {
    return { id: 'llm', name: 'LLM (Gateway)', kind: 'orchestration', state: 'connected', detail: 'stub provider active (tests)' };
  }
  if (provider === 'openai') {
    const base = { id: 'llm', name: 'LLM (OpenAI)', kind: 'orchestration' } as const;
    if (!resolveOpenAIKey()) {
      return {
        ...base,
        state: 'not_configured',
        detail: 'Set OPENAI_API_KEY in .env.local to use LLM_PROVIDER=openai. Agent chat stays not configured until that key is present.',
      };
    }
    return { ...base, state: 'connected', detail: `OpenAI · model ${llmModelId('openai')}` };
  }
  const base = { id: 'llm', name: 'LLM (Gateway)', kind: 'orchestration' } as const;
  const key = resolveGatewayKey();
  if (!key) {
    return {
      ...base,
      state: 'not_configured',
      detail: 'Set AI_GATEWAY_API_KEY in .env.local to enable agent chat via the Vercel AI Gateway.',
    };
  }
  return { ...base, state: 'connected', detail: `Vercel AI Gateway · default model ${llmModelId('gateway')}` };
}
