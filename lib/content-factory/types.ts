export const CONTENT_LANES = [
  'Ideas',
  'Strategy',
  'Design',
  'Writing',
  'Howard records',
  'Video edit',
  'Howard approval',
  'Published',
  'Results',
  'Blocked',
] as const;

export type ContentLane = (typeof CONTENT_LANES)[number];

export const CONTENT_PROJECTS = [
  'Orbit Prism',
  'Howard Vernon Personal Brand',
  'SportsMyndz',
  "Vernon's Basketball Academy",
] as const;

export type ContentProject = (typeof CONTENT_PROJECTS)[number];

export type ContentProjectFilter = 'All' | ContentProject;

export type LaneOwner = 'Strategist' | 'Designer' | 'Writer' | 'Howard' | 'Video Editor' | 'Analyst' | null;

export type ContentCard = {
  id: string;
  title: string;
  project: ContentProject | null;
  platform: string | null;
  assignee: string | null;
  publishDate: string | null;
  dueDate: string | null;
  assetLink: string | null;
  postLink: string | null;
  howardApproved: boolean;
  notes: string | null;
  notionUrl: string | null;
  stage: ContentLane;
  status: string | null;
  previousLane: ContentLane | null;
};

export type ContentFactorySource = 'notion' | 'sample';

export type ContentFactoryBoard = {
  ok: true;
  source: ContentFactorySource;
  banner: string | null;
  notionConfigured: boolean;
  databaseConfigured: boolean;
  canWrite: boolean;
  lastSynced: string;
  setupHref: string;
  missingProperties: string[];
  cards: ContentCard[];
  error: string | null;
};

export type ReviewAction = 'approve' | 'send-back';
