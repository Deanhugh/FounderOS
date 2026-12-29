import { previousWorkingLane } from '@/lib/content-factory/lanes';
import { contentFactoryNotionConfig, notionReady } from '@/lib/content-factory/notion-config';
import { appendNotesOrComment, writePublished, writeStage } from '@/lib/content-factory/notion';
import { loadContentFactoryBoard } from '@/lib/content-factory/load';
import type { ContentLane, ReviewAction } from '@/lib/content-factory/types';

export type ReviewResult = {
  ok: boolean;
  error?: string;
  stage?: ContentLane;
  wrote?: 'notes' | 'comment' | 'stage';
};

export async function applyReviewAction(input: {
  id: string;
  action: ReviewAction;
  comment?: string;
}): Promise<ReviewResult> {
  const config = contentFactoryNotionConfig();
  if (!notionReady(config)) {
    return { ok: false, error: 'Sample mode: Notion writes are off until a key and database ID are configured.' };
  }
  const board = await loadContentFactoryBoard();
  if (board.source !== 'notion') {
    return { ok: false, error: board.error ?? 'Live Notion calendar is not available.' };
  }
  const card = board.cards.find((item) => item.id === input.id);
  if (!card) return { ok: false, error: 'Card not found on the live calendar.' };
  if (card.stage !== 'Howard approval') {
    return { ok: false, error: 'Only cards in Howard approval can be reviewed.' };
  }

  if (input.action === 'approve') {
    await writePublished(card.id, config);
    return { ok: true, stage: 'Published', wrote: 'stage' };
  }

  const comment = input.comment?.trim() ?? '';
  if (!comment) return { ok: false, error: 'Send back requires a comment.' };
  const previous = previousWorkingLane(card);
  await writeStage(card.id, previous, config);
  const wrote = await appendNotesOrComment(card.id, comment, config);
  return { ok: true, stage: previous, wrote };
}
