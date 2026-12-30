/** Software Factory board types. Shared later with Content Factory if the two boards unify. */

export const LANE_IDS = [
  'intake',
  'discovery',
  'spec',
  'budget',
  'ticketing',
  'build',
  'qa',
  'review',
  'launch',
  'retro',
  'blocked',
] as const;

export type LaneId = (typeof LANE_IDS)[number];

export type CiStatus = 'passing' | 'failing' | 'pending' | 'none';

export type LinearStateType = 'triage' | 'backlog' | 'unstarted' | 'started' | 'completed' | 'canceled';

export type FactoryProject = {
  id: string;
  name: string;
  /** GitHub owner/repo slugs that belong to this project. */
  repos: string[];
  /** Linear project names or ids that belong here. */
  linearProjects: string[];
  /** Linear issue key prefixes, e.g. FOS. */
  linearKeys: string[];
};

export type LaneDef = {
  id: LaneId;
  label: string;
  ownerRole: string;
  ownerBots: string[];
  howardGate: boolean;
};

export type LinearIssueInput = {
  id: string;
  identifier: string;
  title: string;
  url: string;
  stateName: string;
  stateType: LinearStateType | string;
  assignee: string | null;
  projectName: string | null;
  labels: string[];
  teamKey: string | null;
};

export type GithubPrInput = {
  number: number;
  title: string;
  body: string;
  url: string;
  branch: string;
  repo: string;
  draft: boolean;
  state: 'open' | 'closed';
  headSha: string;
  ci: CiStatus;
};

export type FactoryCard = {
  id: string;
  title: string;
  projectId: string;
  projectName: string;
  repo: string | null;
  assignee: string | null;
  lane: LaneId;
  linearId: string | null;
  linearUrl: string | null;
  prUrl: string | null;
  prNumber: number | null;
  ci: CiStatus;
  labels: string[];
};

export type SourceState = {
  linear: 'live' | 'missing' | 'error';
  github: 'live' | 'missing' | 'error';
  linearDetail: string;
  githubDetail: string;
};

export type FactoryBoardPayload = {
  ok: true;
  source: 'sample' | 'live' | 'partial';
  banner: string | null;
  syncedAt: string;
  projects: { id: string; name: string }[];
  lanes: LaneDef[];
  cards: FactoryCard[];
  counts: Record<LaneId, number>;
  sources: SourceState;
  autoMerge: { enabled: boolean; revertMinutes: number };
};

export type MapNodeKind = 'stage' | 'bot' | 'gate' | 'rule' | 'decision';

export type MapNode = {
  id: string;
  kind: MapNodeKind;
  label: string;
  owner: string;
  bots: string[];
  detail: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type MapEdge = {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
};

export type ProcessMap = {
  width: number;
  height: number;
  nodes: MapNode[];
  edges: MapEdge[];
};
