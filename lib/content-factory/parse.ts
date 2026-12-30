import { previousWorkingLane, resolveAssignee, resolveStage } from '@/lib/content-factory/lanes';
import { parseProject } from '@/lib/content-factory/projects';
import type { ContentFactoryNotionConfig } from '@/lib/content-factory/notion-config';
import type { ContentCard } from '@/lib/content-factory/types';

type Rich = { plain_text?: string };
type Named = { name?: string | null };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function plain(list: unknown): string {
  if (!Array.isArray(list)) return '';
  return list.map((item) => (item as Rich).plain_text ?? '').join('').trim();
}

export function readTitle(prop: unknown): string {
  const rec = asRecord(prop);
  if (!rec) return 'Untitled';
  const text = plain(rec.title) || plain(rec.rich_text);
  return text || 'Untitled';
}

export function readSelect(prop: unknown): string | null {
  const rec = asRecord(prop);
  if (!rec) return null;
  const select = asRecord(rec.select) ?? asRecord(rec.status);
  const name = (select as Named | null)?.name?.trim();
  if (name) return name;
  const multi = rec.multi_select;
  if (Array.isArray(multi) && multi.length) {
    const names = multi.map((item) => (item as Named).name?.trim()).filter(Boolean);
    return names.length ? names.join(', ') : null;
  }
  const text = plain(rec.rich_text);
  return text || null;
}

export function readPeople(prop: unknown): string | null {
  const rec = asRecord(prop);
  if (!rec) return null;
  if (Array.isArray(rec.people) && rec.people.length) {
    const names = rec.people
      .map((person) => {
        const p = asRecord(person);
        return (typeof p?.name === 'string' && p.name.trim()) || null;
      })
      .filter(Boolean);
    if (names.length) return names.join(', ');
  }
  return readSelect(prop);
}

export function readDate(prop: unknown): string | null {
  const rec = asRecord(prop);
  const date = asRecord(rec?.date);
  const start = typeof date?.start === 'string' ? date.start : null;
  return start;
}

export function readNotes(prop: unknown): string | null {
  const rec = asRecord(prop);
  if (!rec) return null;
  const text = plain(rec.rich_text) || plain(rec.title);
  return text || null;
}

export function readUrl(prop: unknown): string | null {
  const rec = asRecord(prop);
  if (!rec) return null;
  if (typeof rec.url === 'string' && rec.url.trim()) return rec.url.trim();
  const text = plain(rec.rich_text);
  return text || null;
}

export function readCheckbox(prop: unknown): boolean {
  const rec = asRecord(prop);
  return rec?.checkbox === true;
}

export function readRelationIds(prop: unknown): string[] {
  const rec = asRecord(prop);
  if (!rec || !Array.isArray(rec.relation)) return [];
  return rec.relation
    .map((item) => {
      const rel = asRecord(item);
      return typeof rel?.id === 'string' ? rel.id : null;
    })
    .filter((id): id is string => Boolean(id));
}

export function propOf(properties: Record<string, unknown>, name: string): unknown {
  if (properties[name] !== undefined) return properties[name];
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(properties)) {
    if (key.toLowerCase() === lower) return value;
  }
  return undefined;
}

function findTitleProp(properties: Record<string, unknown>, preferred: string): unknown {
  const preferredProp = propOf(properties, preferred);
  if (preferredProp) return preferredProp;
  for (const value of Object.values(properties)) {
    const rec = asRecord(value);
    if (rec?.type === 'title') return value;
  }
  return undefined;
}

export function missingPropertyNames(
  schema: Record<string, unknown> | null | undefined,
  config: ContentFactoryNotionConfig,
): string[] {
  if (!schema) return [];
  const keys = new Set(Object.keys(schema).map((k) => k.toLowerCase()));
  const wanted = [
    config.props.stage,
    config.props.status,
    config.props.project,
    config.props.assignee,
    config.props.platform,
    config.props.publishDate,
    config.props.notes,
  ];
  return wanted.filter((name) => !keys.has(name.toLowerCase()));
}

export function cardFromNotionPage(
  page: {
    id: string;
    url?: string;
    properties?: Record<string, unknown>;
  },
  config: ContentFactoryNotionConfig,
  relationTitles: Record<string, string> = {},
): ContentCard | null {
  const properties = page.properties ?? {};
  const title = readTitle(findTitleProp(properties, config.props.title));
  const stageRaw = readSelect(propOf(properties, config.props.stage));
  const status = readSelect(propOf(properties, config.props.status));
  const stage = resolveStage(stageRaw, status);
  if (!stage) return null;

  const project = parseProject(readSelect(propOf(properties, config.props.project)));
  const platformProp = propOf(properties, config.props.platform) ?? propOf(properties, config.props.channel);
  const relationIds = readRelationIds(platformProp);
  const related = relationIds.map((id) => relationTitles[id]).filter(Boolean);
  const platform = related.length ? related.join(', ') : readSelect(platformProp);

  const assignee = resolveAssignee(
    readPeople(propOf(properties, config.props.assignee)),
    readPeople(propOf(properties, config.props.writer)),
    readPeople(propOf(properties, config.props.design)),
  );
  const publishDate = readDate(propOf(properties, config.props.publishDate));
  const dueDate = readDate(propOf(properties, config.props.dueDate));
  const notes = readNotes(propOf(properties, config.props.notes));
  return {
    id: page.id,
    title,
    project,
    platform,
    assignee,
    publishDate,
    dueDate,
    assetLink: readUrl(propOf(properties, config.props.assetLink)),
    postLink: readUrl(propOf(properties, config.props.postLink)),
    howardApproved: readCheckbox(propOf(properties, config.props.howardApproved)),
    notes,
    notionUrl: page.url ?? null,
    stage,
    status,
    previousLane: previousWorkingLane({ platform }),
  };
}
