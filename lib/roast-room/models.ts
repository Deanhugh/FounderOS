/**
 * OpenAI model defaults for Roast Room.
 *
 * Checked against https://developers.openai.com/api/docs/models on 2026-12-11:
 * - gpt-6.2-sol — "go-to model for everyday work, from coding to powering agents at scale"
 * - gpt-6.2-astra — "most capable model for your hardest projects"
 *
 * Seats are the many calls (a Sonnet-shaped job). The Chair is the few hard
 * calls (an Opus-shaped job). Neither id is invented: both are listed model
 * ids on that page. Settings can replace them; the adapter does not refuse
 * an id it has not seen, so a newer model can be typed in without a code change.
 */

export const OPENAI_SEAT_MODEL = 'gpt-6.2-sol';
export const OPENAI_CHAIR_MODEL = 'gpt-6.2-astra';

/** Standard rates published on the model pages the same day. Not a live quote. */
export const OPENAI_PRICE_NOTE =
  'OpenAI standard rates on 11 Dec 2026: gpt-6.2-sol (seats) is $2 input and $10 output per million tokens; gpt-6.2-astra (the Chair) is $8 and $40. You are billed per token. Each seat call sends that advisor\'s brain, so a council is a real charge on the key from /setup.';

const MODEL_RE = /^[A-Za-z0-9._:-]{1,80}$/;

export function isModelId(value: string): boolean {
  return MODEL_RE.test(value);
}
