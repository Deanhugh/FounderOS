import { setupHrefFor } from '@/lib/integrations-catalog';
import { filterCardsByProject, parseProjectFilter } from '@/lib/content-factory/projects';
import { contentFactoryNotionConfig, notionReady } from '@/lib/content-factory/notion-config';
import { readNotionCalendar } from '@/lib/content-factory/notion';
import { SAMPLE_BANNER, SAMPLE_CARDS } from '@/lib/content-factory/sample';
import type { ContentFactoryBoard, ContentProjectFilter } from '@/lib/content-factory/types';

function sampleBoard(reason: string, extra?: Partial<ContentFactoryBoard>): ContentFactoryBoard {
  const config = contentFactoryNotionConfig();
  return {
    ok: true,
    source: 'sample',
    banner: `${SAMPLE_BANNER} ${reason}`.trim(),
    notionConfigured: Boolean(config.apiKey),
    databaseConfigured: Boolean(config.databaseId || config.dataSourceId),
    canWrite: false,
    lastSynced: new Date().toISOString(),
    setupHref: setupHrefFor('notion'),
    missingProperties: [],
    cards: SAMPLE_CARDS,
    error: extra?.error ?? null,
    ...extra,
  };
}

export async function loadContentFactoryBoard(project?: string | null): Promise<ContentFactoryBoard> {
  const filter: ContentProjectFilter = parseProjectFilter(project);
  const config = contentFactoryNotionConfig();
  if (!config.apiKey) {
    const board = sampleBoard('Add the Notion key on Connections.');
    return { ...board, cards: filterCardsByProject(board.cards, filter) };
  }
  if (!notionReady(config)) {
    const board = sampleBoard('Set CONTENT_FACTORY_DATABASE_ID after sharing the calendar with the integration.');
    return { ...board, cards: filterCardsByProject(board.cards, filter) };
  }
  try {
    const live = await readNotionCalendar(config);
    return {
      ok: true,
      source: 'notion',
      banner: live.missingProperties.length
        ? `Live Notion calendar. Missing properties degrade: ${live.missingProperties.join(', ')}.`
        : null,
      notionConfigured: true,
      databaseConfigured: true,
      canWrite: true,
      lastSynced: new Date().toISOString(),
      setupHref: setupHrefFor('notion'),
      missingProperties: live.missingProperties,
      cards: filterCardsByProject(live.cards, filter),
      error: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const board = sampleBoard('Live read failed, so example data is shown.', { error: message });
    return { ...board, cards: filterCardsByProject(board.cards, filter) };
  }
}

export function reviewCards(board: ContentFactoryBoard) {
  return board.cards.filter((card) => card.stage === 'Howard approval');
}
