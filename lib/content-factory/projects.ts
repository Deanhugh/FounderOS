import { CONTENT_PROJECTS, type ContentCard, type ContentProject, type ContentProjectFilter } from '@/lib/content-factory/types';

export const PROJECT_TABS: ContentProjectFilter[] = ['All', ...CONTENT_PROJECTS];

export const PROJECT_TOKEN: Record<ContentProject, string> = {
  'Orbit Prism': '--cf-orbit',
  'Howard Vernon Personal Brand': '--cf-personal',
  SportsMyndz: '--cf-sports',
  "Vernon's Basketball Academy": '--cf-vba',
};

/** Notion Brand select values mapped onto the UI project labels. */
export const BRAND_TO_PROJECT: Record<string, ContentProject> = {
  'howard vernon': 'Howard Vernon Personal Brand',
  'howard vernon personal brand': 'Howard Vernon Personal Brand',
  'orbit prism': 'Orbit Prism',
  sportsmyndz: 'SportsMyndz',
  "vernon's basketball academy": "Vernon's Basketball Academy",
  'vernons basketball academy': "Vernon's Basketball Academy",
};

const PROJECT_SET = new Set<string>(CONTENT_PROJECTS);

export function isContentProject(value: string | null | undefined): value is ContentProject {
  return Boolean(value && PROJECT_SET.has(value));
}

export function parseProject(value: string | null | undefined): ContentProject | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return null;
  if (isContentProject(trimmed)) return trimmed;
  return BRAND_TO_PROJECT[trimmed.toLowerCase()] ?? null;
}

export function filterCardsByProject<T extends Pick<ContentCard, 'project'>>(
  cards: T[],
  project: ContentProjectFilter,
): T[] {
  if (project === 'All') return cards;
  return cards.filter((card) => card.project === project);
}

export function parseProjectFilter(raw: string | null | undefined): ContentProjectFilter {
  if (!raw || raw === 'All') return 'All';
  if (isContentProject(raw)) return raw;
  return parseProject(raw) ?? 'All';
}

export function projectToken(project: ContentProject | null): string {
  return project ? PROJECT_TOKEN[project] : '--cf-unassigned';
}
