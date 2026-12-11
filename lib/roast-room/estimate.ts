/**
 * Call counts follow the upstream council: one Chair setup, a card per seat
 * per round, then Chair calls for the fault lines, the draft, and the verdict.
 * Quick mode skips the draft and the vote when the room already agrees.
 */

export const DEFAULT_FULL_SEATS = 7;
export const QUICK_SEATS = 4;
export const FULL_MIN_SEATS = 5;
export const FULL_MAX_SEATS = 9;

export type CallEstimate = {
  /** The number to show before the owner runs it. */
  calls: number;
  min: number;
  max: number;
  detail: string;
};

export function estimateCalls(mode: 'full' | 'quick'): CallEstimate {
  if (mode === 'quick') {
    const min = 3 + QUICK_SEATS * 2;
    const max = 4 + QUICK_SEATS * 3;
    return {
      calls: min,
      min,
      max,
      detail: `Quick council: ${QUICK_SEATS} seats, usually ${min} API calls (${QUICK_SEATS} opening cards, ${QUICK_SEATS} debate cards, and 3 Chair calls). If the room still disagrees or someone flags ruin, a vote round adds 5 calls (${max} in all).`,
    };
  }
  const calls = 4 + DEFAULT_FULL_SEATS * 3;
  const min = 4 + FULL_MIN_SEATS * 3;
  const max = 4 + FULL_MAX_SEATS * 3;
  return {
    calls,
    min,
    max,
    detail: `Full council: about ${calls} API calls for the default board of ${DEFAULT_FULL_SEATS} (${DEFAULT_FULL_SEATS} seats × 3 rounds, plus 4 Chair calls: setup, fault lines, draft, and the verdict). The Chair can seat ${FULL_MIN_SEATS} to ${FULL_MAX_SEATS} advisors, which is ${min} to ${max} calls.`,
  };
}
