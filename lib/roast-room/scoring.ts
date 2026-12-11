/** Verdict bands and the ruin cap. From Roast Room references/scoring.md. */

export const VERDICT_LABELS = ['GO', 'GO WITH CONDITIONS', 'RESHAPE', 'WAIT', "DON'T DO IT"] as const;
export type VerdictLabel = (typeof VERDICT_LABELS)[number];

export function bandFor(score: number | null): VerdictLabel {
  if (score == null) return 'RESHAPE';
  if (score >= 7.5) return 'GO';
  if (score >= 6) return 'GO WITH CONDITIONS';
  if (score >= 4.5) return 'RESHAPE';
  return "DON'T DO IT";
}

/**
 * A seat at ruin risk likely caps the verdict at RESHAPE. GO and
 * GO WITH CONDITIONS are the only bands above that line. WAIT and
 * DON'T DO IT already sit at or under the cap.
 */
export function applyRuinCap(label: string, ruinLikely: boolean): { label: VerdictLabel | string; capped: boolean } {
  if (!ruinLikely) return { label, capped: false };
  if (label === 'GO' || label === 'GO WITH CONDITIONS') return { label: 'RESHAPE', capped: true };
  return { label, capped: false };
}

export const RUIN_CAP_NOTE =
  'Ruin cap: a seat marked ruin risk likely, so the verdict stays at RESHAPE until a mitigation that seat endorsed is in the conditions.';
