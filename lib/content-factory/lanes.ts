import { CONTENT_LANES, type ContentLane, type LaneOwner } from '@/lib/content-factory/types';

export const LANE_OWNERS: Record<ContentLane, LaneOwner> = {
  Ideas: 'Strategist',
  Strategy: 'Strategist',
  Design: 'Designer',
  Writing: 'Writer',
  'Howard records': 'Howard',
  'Video edit': 'Video Editor',
  'Howard approval': 'Howard',
  Published: null,
  Results: 'Analyst',
  Blocked: null,
};

/**
 * Status fallback when Stage is empty. Won't do is hidden (null), not a lane.
 * Keys are matched case-insensitively after trim.
 */
export const STATUS_TO_STAGE: Record<string, ContentLane | null> = {
  idea: 'Ideas',
  new: 'Ideas',
  next: 'Strategy',
  working: 'Writing',
  'in progress': 'Writing',
  filming: 'Howard records',
  editing: 'Video edit',
  scheduled: 'Howard approval',
  published: 'Published',
  done: 'Published',
  "won't do": null,
  'wont do': null,
};

const LANE_SET = new Set<string>(CONTENT_LANES);

export function isContentLane(value: string | null | undefined): value is ContentLane {
  return Boolean(value && LANE_SET.has(value));
}

export function mapStatusToStage(status: string | null | undefined): ContentLane | null | undefined {
  if (!status?.trim()) return undefined;
  const key = status.trim().toLowerCase();
  if (key in STATUS_TO_STAGE) return STATUS_TO_STAGE[key];
  return undefined;
}

export function isHiddenStatus(status: string | null | undefined): boolean {
  return mapStatusToStage(status) === null;
}

/**
 * Stage wins when it is a known lane. Otherwise map Status.
 * Returns null when the card should be hidden (Won't do with no Stage).
 * Unknown or empty values land in Ideas so a card is never dropped silently
 * unless Status says Won't do.
 */
export function resolveStage(
  stage: string | null | undefined,
  status: string | null | undefined,
): ContentLane | null {
  if (isContentLane(stage?.trim())) return stage!.trim() as ContentLane;
  const mapped = mapStatusToStage(status);
  if (mapped === null) return null;
  return mapped ?? 'Ideas';
}

export function laneCounts(cards: { stage: ContentLane }[]): Record<ContentLane, number> {
  const counts = Object.fromEntries(CONTENT_LANES.map((lane) => [lane, 0])) as Record<ContentLane, number>;
  for (const card of cards) counts[card.stage] += 1;
  return counts;
}

const VIDEO_HINT = /youtube|tiktok|reel|short|video|vimeo/i;

/** Working lane a Howard-approval card returns to. */
export function previousWorkingLane(card: {
  previousLane?: ContentLane | null;
  platform?: string | null;
}): ContentLane {
  if (
    card.previousLane &&
    card.previousLane !== 'Howard approval' &&
    card.previousLane !== 'Published' &&
    card.previousLane !== 'Results'
  ) {
    return card.previousLane;
  }
  if (card.platform && VIDEO_HINT.test(card.platform)) return 'Video edit';
  return 'Writing';
}

export function excerptNotes(notes: string | null | undefined, max = 180): string {
  const text = (notes ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

/** Assignee select, else Writer, else Design. */
export function resolveAssignee(
  assignee: string | null | undefined,
  writer: string | null | undefined,
  design: string | null | undefined,
): string | null {
  return assignee?.trim() || writer?.trim() || design?.trim() || null;
}
