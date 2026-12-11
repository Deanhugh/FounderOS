/**
 * Starts a council and keeps it in the database so a refresh can reopen it.
 * The provider is OpenAI unless a test installed a stand-in.
 */
import { getDb } from '@/lib/data';
import { executeCouncil, type CouncilSession, type RoastMode } from '@/lib/roast-room/council';
import { MISSING_KEY_MESSAGE, openAIKey, redactKey } from '@/lib/roast-room/key';
import { emptyUsage, createProvider, type ModelProvider } from '@/lib/roast-room/provider';

const live = new Set<string>();
let testProvider: ModelProvider | null = null;

export function setRoastProviderForTests(provider: ModelProvider | null): void {
  testProvider = provider;
}

function providerFor(usage: CouncilSession['usage']): ModelProvider {
  if (testProvider) return testProvider;
  const key = openAIKey();
  if (!key) throw new Error(MISSING_KEY_MESSAGE);
  return createProvider('openai', { apiKey: key, usage });
}

function repo() {
  return getDb().roast;
}

function persist(session: CouncilSession): void {
  repo().save(session);
}

export function readSession(id: string): CouncilSession | null {
  const session = repo().get(id);
  if (!session) return null;
  if (session.status === 'running' && !live.has(id)) {
    session.status = 'error';
    session.error = 'This council stopped before it finished.';
    session.phase = 'Stopped';
    persist(session);
  }
  return session;
}

export function startCouncil(prompt: string, mode: RoastMode): { id: string } {
  if (!testProvider && !openAIKey()) throw new Error(MISSING_KEY_MESSAGE);
  const models = repo().settings();
  const now = new Date().toISOString();
  const id = `${now.slice(0, 10)}-${Date.now().toString(36)}`;
  const session: CouncilSession = {
    id,
    prompt,
    mode,
    status: 'running',
    title: prompt.slice(0, 80),
    createdAt: now,
    updatedAt: now,
    phase: 'Starting',
    error: null,
    state: { prompt, mode, pick: false, board: [], seats: [], cards: { 1: {}, 2: {}, 3: {} }, scores: {}, rounds: [] },
    events: [],
    verdictMd: '',
    usage: emptyUsage(),
  };
  live.add(id);
  persist(session);
  const provider = providerFor(session.usage);
  void executeCouncil(session, provider, { seat: models.seatModel, chair: models.chairModel }, () => persist(session))
    .catch((err: unknown) => {
      session.status = 'error';
      session.error = redactKey(err instanceof Error ? err.message : 'The council failed.').slice(0, 400);
      session.phase = 'Error';
      session.updatedAt = new Date().toISOString();
      persist(session);
    })
    .finally(() => live.delete(id));
  return { id };
}
