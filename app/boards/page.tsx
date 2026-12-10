import { Suspense } from 'react';
import { BoardsWorkspace } from '@/components/boards/BoardsWorkspace';
import { BoardError, boardsStatus, listBoards, readBoardRules, type BoardListItem } from '@/lib/boards/store';

export const dynamic = 'force-dynamic';

/**
 * /boards: Excalidraw whiteboards for planning videos, saved as .excalidraw.md
 * files in the Obsidian vault (OBSIDIAN_BOARDS_DIR), with an AI agent beside
 * the canvas. Off, with the reason, until the vault is configured.
 */
export default function BoardsPage() {
  const status = boardsStatus();
  const rules = readBoardRules();
  let boards: BoardListItem[] = [];
  let listError: string | undefined;
  if (status.enabled) {
    try {
      boards = listBoards();
    } catch (err) {
      listError = err instanceof BoardError ? err.message : 'The boards folder could not be read.';
    }
  }
  return (
    <Suspense fallback={null}>
      <BoardsWorkspace status={status} initialBoards={boards} rulesSource={rules.source} listError={listError} />
    </Suspense>
  );
}
