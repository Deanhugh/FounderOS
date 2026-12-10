import { afterEach, describe, expect, test, vi } from 'vitest';

/**
 * OpenAI provider selection and status. generateText is mocked: these tests
 * must not call the network or spend credits.
 */
const { generateText } = vi.hoisted(() => ({
  generateText: vi.fn(async (_args?: { model?: { modelId?: string; apiKey?: string; via?: string } }) => ({
    text: 'from-openai',
    steps: [] as unknown[],
  })),
}));

vi.mock('ai', () => ({
  generateText: (args: { model?: { modelId?: string; apiKey?: string; via?: string } }) => generateText(args),
  tool: (spec: unknown) => spec,
  stepCountIs: () => ({}),
  gateway: (id: string) => ({ id, kind: 'gateway' }),
}));

vi.mock('@ai-sdk/openai', () => ({
  createOpenAI: (opts: { apiKey?: string }) => {
    const provider = (modelId: string) => ({ modelId, apiKey: opts.apiKey, via: 'call' });
    provider.chat = (modelId: string) => ({ modelId, apiKey: opts.apiKey, via: 'chat' });
    return provider;
  },
}));

import { chat, getLlmProvider, llmModelId, llmProviderName, llmStatus } from '@/lib/connectors/llm';

const prev = {
  provider: process.env.LLM_PROVIDER,
  gateway: process.env.AI_GATEWAY_API_KEY,
  openai: process.env.OPENAI_API_KEY,
  model: process.env.LLM_MODEL,
};

afterEach(() => {
  generateText.mockClear();
  if (prev.provider === undefined) delete process.env.LLM_PROVIDER;
  else process.env.LLM_PROVIDER = prev.provider;
  if (prev.gateway === undefined) delete process.env.AI_GATEWAY_API_KEY;
  else process.env.AI_GATEWAY_API_KEY = prev.gateway;
  if (prev.openai === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = prev.openai;
  if (prev.model === undefined) delete process.env.LLM_MODEL;
  else process.env.LLM_MODEL = prev.model;
});

describe('LLM provider selection', () => {
  test('gateway stays the default; openai and stub are explicit', () => {
    expect(llmProviderName({ LLM_PROVIDER: undefined })).toBe('gateway');
    expect(llmProviderName({ LLM_PROVIDER: '' })).toBe('gateway');
    expect(llmProviderName({ LLM_PROVIDER: 'gateway' })).toBe('gateway');
    expect(llmProviderName({ LLM_PROVIDER: 'openai' })).toBe('openai');
    expect(llmProviderName({ LLM_PROVIDER: 'stub' })).toBe('stub');
    expect(llmProviderName({ LLM_PROVIDER: 'OpenAI' })).toBe('openai');
  });

  test('getLlmProvider follows LLM_PROVIDER and leaves stub offline', () => {
    delete process.env.LLM_PROVIDER;
    expect(getLlmProvider().name).toBe('gateway');
    process.env.LLM_PROVIDER = 'openai';
    expect(getLlmProvider().name).toBe('openai');
    process.env.LLM_PROVIDER = 'stub';
    expect(getLlmProvider().name).toBe('stub');
  });

  test('OpenAI model defaults to gpt-4o and strips a leading openai/', () => {
    expect(llmModelId('openai', {})).toBe('gpt-4o');
    expect(llmModelId('openai', { LLM_MODEL: 'gpt-4.1-mini' })).toBe('gpt-4.1-mini');
    expect(llmModelId('openai', { LLM_MODEL: 'openai/gpt-4o' })).toBe('gpt-4o');
    expect(llmModelId('gateway', {})).toBe('anthropic/claude-sonnet-5');
  });
});

describe('llmStatus follows the chosen provider', () => {
  test('openai with no key is not configured, even when the gateway key is set', async () => {
    process.env.LLM_PROVIDER = 'openai';
    delete process.env.OPENAI_API_KEY;
    process.env.AI_GATEWAY_API_KEY = 'gateway-key';
    const status = await llmStatus();
    expect(status.state).toBe('not_configured');
    expect(status.name).toBe('LLM (OpenAI)');
    expect(status.detail).toMatch(/OPENAI_API_KEY/);
    expect(status.detail.toLowerCase()).not.toMatch(/connected/);
  });

  test('openai with a key is connected and names the model; a blank key is not', async () => {
    process.env.LLM_PROVIDER = 'openai';
    process.env.OPENAI_API_KEY = 'sk-test';
    delete process.env.LLM_MODEL;
    delete process.env.AI_GATEWAY_API_KEY;
    const status = await llmStatus();
    expect(status.state).toBe('connected');
    expect(status.detail).toContain('gpt-4o');
    process.env.OPENAI_API_KEY = '   ';
    const blank = await llmStatus();
    expect(blank.state).toBe('not_configured');
  });

  test('gateway ignores an OpenAI key and stays not configured without its own key', async () => {
    delete process.env.LLM_PROVIDER;
    delete process.env.AI_GATEWAY_API_KEY;
    process.env.OPENAI_API_KEY = 'sk-test';
    const status = await llmStatus();
    expect(status.state).toBe('not_configured');
    expect(status.name).toBe('LLM (Gateway)');
    expect(status.detail).toMatch(/AI_GATEWAY_API_KEY/);
  });

  test('stub stays connected and does not look at either key', async () => {
    process.env.LLM_PROVIDER = 'stub';
    delete process.env.OPENAI_API_KEY;
    delete process.env.AI_GATEWAY_API_KEY;
    const status = await llmStatus();
    expect(status.state).toBe('connected');
    expect(status.detail).toMatch(/stub/);
  });
});

describe('openai chat is mocked', () => {
  test('missing key throws before any provider call', async () => {
    process.env.LLM_PROVIDER = 'openai';
    delete process.env.OPENAI_API_KEY;
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await expect(chat({ messages: [{ role: 'user', content: 'hi' }] })).rejects.toThrow(/OPENAI_API_KEY/);
    expect(generateText).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  test('a configured openai chat uses the mocked model and does not call fetch', async () => {
    process.env.LLM_PROVIDER = 'openai';
    process.env.OPENAI_API_KEY = 'sk-test';
    process.env.LLM_MODEL = 'gpt-4o-mini';
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const res = await chat({ messages: [{ role: 'user', content: 'hi' }] });
    expect(res.text).toBe('from-openai');
    expect(generateText).toHaveBeenCalledOnce();
    const arg = generateText.mock.calls[0]?.[0];
    expect(arg?.model).toMatchObject({ modelId: 'gpt-4o-mini', apiKey: 'sk-test', via: 'chat' });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
