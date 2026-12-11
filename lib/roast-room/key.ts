import { CRED_FILES, resolveCred } from '@/lib/creds';

/** Shown on /roast-room and returned by the API when OPENAI_API_KEY is absent. */
export const MISSING_KEY_MESSAGE = 'Add your OpenAI key on /setup';

/**
 * The same key the rest of the OS uses (LLM_PROVIDER=openai, Content Lab
 * Whisper). Resolved like every other connector: .env.local, then the
 * process, then the operator's cred files. The value is never logged.
 */
export function openAIKey(): string | undefined {
  const value = resolveCred('OPENAI_API_KEY', [CRED_FILES.agentsEnv, CRED_FILES.socialMedia]);
  return value?.trim() ? value.trim() : undefined;
}

/** Drop a key that an upstream error body happened to echo. */
export function redactKey(message: string, key: string | undefined = openAIKey()): string {
  if (!key) return message;
  return message.split(key).join('[redacted]');
}
