import { Client } from '@notionhq/client';
import {
  cardFromNotionPage,
  missingPropertyNames,
  propOf,
  readNotes,
  readRelationIds,
  readTitle,
} from '@/lib/content-factory/parse';
import { contentFactoryNotionConfig, type ContentFactoryNotionConfig } from '@/lib/content-factory/notion-config';
import type { ContentCard, ContentLane } from '@/lib/content-factory/types';

function clientFor(config: ContentFactoryNotionConfig): Client | null {
  return config.apiKey ? new Client({ auth: config.apiKey }) : null;
}

async function resolveDataSourceId(notion: Client, config: ContentFactoryNotionConfig): Promise<string> {
  if (config.dataSourceId) return config.dataSourceId;
  if (!config.databaseId) throw new Error('CONTENT_FACTORY_DATABASE_ID is not set');
  const db = (await notion.databases.retrieve({ database_id: config.databaseId })) as {
    data_sources?: { id: string }[];
  };
  const id = db.data_sources?.[0]?.id;
  if (!id) throw new Error('Notion database has no data source. Share the database with the integration.');
  return id;
}

async function queryAll(notion: Client, dataSourceId: string): Promise<Array<{ id: string; url?: string; properties?: Record<string, unknown> }>> {
  const pages: Array<{ id: string; url?: string; properties?: Record<string, unknown> }> = [];
  let cursor: string | undefined;
  do {
    const res = await notion.dataSources.query({
      data_source_id: dataSourceId,
      start_cursor: cursor,
      page_size: 100,
    });
    for (const row of res.results) {
      const page = row as { id: string; url?: string; properties?: Record<string, unknown>; object?: string };
      if (page.object && page.object !== 'page') continue;
      pages.push(page);
    }
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor);
  return pages;
}

export async function readNotionCalendar(
  config: ContentFactoryNotionConfig = contentFactoryNotionConfig(),
): Promise<{ cards: ContentCard[]; missingProperties: string[] }> {
  const notion = clientFor(config);
  if (!notion) throw new Error('NOTION_API_KEY is not set');
  const dataSourceId = await resolveDataSourceId(notion, config);
  let schema: Record<string, unknown> | null = null;
  try {
    const source = (await notion.dataSources.retrieve({ data_source_id: dataSourceId })) as {
      properties?: Record<string, unknown>;
    };
    schema = source.properties ?? null;
  } catch {
    schema = null;
  }
  const pages = await queryAll(notion, dataSourceId);
  const relationTitles = await resolveRelationTitles(notion, pages, config);
  return {
    cards: pages
      .map((page) => cardFromNotionPage(page, config, relationTitles))
      .filter((card): card is ContentCard => card !== null),
    missingProperties: missingPropertyNames(schema, config),
  };
}

async function resolveRelationTitles(
  notion: Client,
  pages: Array<{ properties?: Record<string, unknown> }>,
  config: ContentFactoryNotionConfig,
): Promise<Record<string, string>> {
  const ids = new Set<string>();
  for (const page of pages) {
    const properties = page.properties ?? {};
    for (const id of readRelationIds(propOf(properties, config.props.platform))) ids.add(id);
  }
  const titles: Record<string, string> = {};
  for (const id of ids) {
    try {
      const related = (await notion.pages.retrieve({ page_id: id })) as {
        properties?: Record<string, unknown>;
      };
      const properties = related.properties ?? {};
      let title = 'Untitled';
      for (const value of Object.values(properties)) {
        const rec = value as { type?: string };
        if (rec?.type === 'title') {
          title = readTitle(value);
          break;
        }
      }
      titles[id] = title;
    } catch {
      titles[id] = 'Platform';
    }
  }
  return titles;
}

function richText(content: string) {
  return [{ type: 'text' as const, text: { content: content.slice(0, 2000) } }];
}

async function pageProperties(notion: Client, pageId: string): Promise<Record<string, unknown>> {
  const page = (await notion.pages.retrieve({ page_id: pageId })) as { properties?: Record<string, unknown> };
  return page.properties ?? {};
}

function hasProp(properties: Record<string, unknown>, name: string): boolean {
  return Object.keys(properties).some((key) => key.toLowerCase() === name.toLowerCase());
}

function propKey(properties: Record<string, unknown>, name: string): string | null {
  return Object.keys(properties).find((key) => key.toLowerCase() === name.toLowerCase()) ?? null;
}

export async function writeStage(
  pageId: string,
  stage: ContentLane,
  config: ContentFactoryNotionConfig = contentFactoryNotionConfig(),
): Promise<void> {
  const notion = clientFor(config);
  if (!notion) throw new Error('NOTION_API_KEY is not set');
  const properties = await pageProperties(notion, pageId);
  const stageKey = propKey(properties, config.props.stage);
  const statusKey = propKey(properties, config.props.status);
  const patch: Record<string, unknown> = {};
  if (stageKey) {
    const current = properties[stageKey] as { type?: string };
    patch[stageKey] = current?.type === 'status' ? { status: { name: stage } } : { select: { name: stage } };
  } else if (statusKey && stage === 'Published') {
    const current = properties[statusKey] as { type?: string };
    patch[statusKey] = current?.type === 'status' ? { status: { name: 'Published' } } : { select: { name: 'Published' } };
  } else {
    throw new Error(`Notion page has no ${config.props.stage} property`);
  }
  await notion.pages.update({ page_id: pageId, properties: patch as never });
}

export async function writePublished(
  pageId: string,
  config: ContentFactoryNotionConfig = contentFactoryNotionConfig(),
): Promise<void> {
  const notion = clientFor(config);
  if (!notion) throw new Error('NOTION_API_KEY is not set');
  const properties = await pageProperties(notion, pageId);
  const stageKey = propKey(properties, config.props.stage);
  const approvedKey = propKey(properties, config.props.howardApproved);
  const statusKey = propKey(properties, config.props.status);
  const patch: Record<string, unknown> = {};
  if (stageKey) {
    const current = properties[stageKey] as { type?: string };
    patch[stageKey] = current?.type === 'status' ? { status: { name: 'Published' } } : { select: { name: 'Published' } };
  } else if (statusKey) {
    const current = properties[statusKey] as { type?: string };
    patch[statusKey] = current?.type === 'status' ? { status: { name: 'Published' } } : { select: { name: 'Published' } };
  } else {
    throw new Error(`Notion page has no ${config.props.stage} property`);
  }
  if (approvedKey) patch[approvedKey] = { checkbox: true };
  await notion.pages.update({ page_id: pageId, properties: patch as never });
}

export async function appendNotesOrComment(
  pageId: string,
  comment: string,
  config: ContentFactoryNotionConfig = contentFactoryNotionConfig(),
): Promise<'notes' | 'comment'> {
  const notion = clientFor(config);
  if (!notion) throw new Error('NOTION_API_KEY is not set');
  const properties = await pageProperties(notion, pageId);
  const notesKey = propKey(properties, config.props.notes);
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const line = `Send back (${stamp}): ${comment.trim()}`;
  if (notesKey && hasProp(properties, config.props.notes)) {
    const existing = readNotes(properties[notesKey]) ?? '';
    const next = existing ? `${existing}\n${line}` : line;
    await notion.pages.update({
      page_id: pageId,
      properties: { [notesKey]: { rich_text: richText(next) } } as never,
    });
    return 'notes';
  }
  await notion.comments.create({
    parent: { page_id: pageId },
    rich_text: richText(line),
  });
  return 'comment';
}
