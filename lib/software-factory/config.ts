/**
 * Software Factory typed config: projects, repo mapping, lanes, Linear state
 * mapping, and the auto-merge switch. Edit this file to add a project or remap
 * a Linear workflow. Nothing here writes to Linear or GitHub.
 */
import type { FactoryProject, LaneDef, LaneId, LinearStateType } from '@/lib/software-factory/types';

export const SAMPLE_BANNER = 'Example data. Linear and GitHub keys are not driving this board.';

/** Optional per-repo auto-merge with a 60-minute auto-revert. Off by default. */
export const AUTO_MERGE = {
  enabled: false,
  revertMinutes: 60,
} as const;

export const SOFTWARE_FACTORY_PROJECTS: FactoryProject[] = [
  {
    id: 'orbit-prism',
    name: 'Orbit Prism',
    repos: ['orbit-prism'],
    linearProjects: ['Orbit Prism'],
    linearKeys: ['OP', 'ORB'],
  },
  {
    id: 'founderos',
    name: 'FounderOS',
    repos: ['FounderOS', 'founderos'],
    linearProjects: ['FounderOS'],
    linearKeys: ['FOS', 'FO'],
  },
  {
    id: 'command-center',
    name: 'Command Center',
    repos: ['command-center'],
    linearProjects: ['Command Center'],
    linearKeys: ['CC'],
  },
  {
    id: 'contouron',
    name: 'Contouron',
    repos: ['contouron'],
    linearProjects: ['Contouron'],
    linearKeys: ['CON'],
  },
  {
    id: 'inherent-light',
    name: 'Inherent Light',
    repos: ['inherent-light'],
    linearProjects: ['Inherent Light'],
    linearKeys: ['IL'],
  },
  {
    id: 'orbit-prism-os',
    name: 'Orbit Prism OS',
    repos: ['orbit-prism-os'],
    linearProjects: ['Orbit Prism OS'],
    linearKeys: ['OPOS'],
  },
];

export const LANES: LaneDef[] = [
  { id: 'intake', label: 'Intake', ownerRole: 'Project Manager', ownerBots: ['Ken'], howardGate: false },
  { id: 'discovery', label: 'Discovery', ownerRole: 'Architect / Engineers', ownerBots: ['Sergey'], howardGate: false },
  { id: 'spec', label: 'Spec & Design', ownerRole: 'Architect / Engineers', ownerBots: ['Sergey', 'Sam', 'Marshall'], howardGate: false },
  { id: 'budget', label: 'Budget approval', ownerRole: 'Howard', ownerBots: ['Howard'], howardGate: true },
  { id: 'ticketing', label: 'Ticketing', ownerRole: 'Project Manager', ownerBots: ['Ken'], howardGate: false },
  { id: 'build', label: 'Build', ownerRole: 'Architect / Engineers', ownerBots: ['Marshall', 'Sergey', 'ML Carr'], howardGate: false },
  { id: 'qa', label: 'Verification / QA', ownerRole: 'QA Tester and Evals', ownerBots: ['Will', 'Eve'], howardGate: false },
  { id: 'review', label: 'Review', ownerRole: 'Howard', ownerBots: ['Howard'], howardGate: true },
  { id: 'launch', label: 'Launch', ownerRole: 'Infrastructure Engineer', ownerBots: ['Hans'], howardGate: false },
  { id: 'retro', label: 'Retro', ownerRole: 'Project Manager', ownerBots: ['Ken'], howardGate: false },
  { id: 'blocked', label: 'Blocked', ownerRole: 'Project Manager', ownerBots: ['Ken', 'Humphrey'], howardGate: false },
];

/** Linear workflow state names (lowercased) to lanes. */
export const STATE_NAME_TO_LANE: Record<string, LaneId | 'hidden'> = {
  backlog: 'intake',
  triage: 'intake',
  intake: 'intake',
  discovery: 'discovery',
  'spec & design': 'spec',
  spec: 'spec',
  design: 'spec',
  'budget approval': 'budget',
  budget: 'budget',
  todo: 'ticketing',
  ticketing: 'ticketing',
  'in progress': 'build',
  build: 'build',
  'in review': 'review',
  review: 'review',
  done: 'launch',
  launch: 'launch',
  retro: 'retro',
  blocked: 'blocked',
  canceled: 'hidden',
  cancelled: 'hidden',
  duplicate: 'hidden',
};

/** Fallback when the state name is custom: Linear state type. */
export const STATE_TYPE_TO_LANE: Record<LinearStateType, LaneId | 'hidden'> = {
  triage: 'intake',
  backlog: 'intake',
  unstarted: 'ticketing',
  started: 'build',
  completed: 'launch',
  canceled: 'hidden',
};

/** Labels that override the Linear state. First match wins, in this order. */
export const LABEL_TO_LANE: { label: string; lane: LaneId }[] = [
  { label: 'blocked', lane: 'blocked' },
  { label: 'budget', lane: 'budget' },
  { label: 'budget-approval', lane: 'budget' },
  { label: 'discovery', lane: 'discovery' },
  { label: 'spec', lane: 'spec' },
  { label: 'design', lane: 'spec' },
  { label: 'qa', lane: 'qa' },
  { label: 'verification', lane: 'qa' },
  { label: 'retro', lane: 'retro' },
];

export const BOTS = [
  { name: 'Ken', role: 'Project Manager' },
  { name: 'Sergey', role: 'Backend Engineering Architect' },
  { name: 'Marshall', role: 'Frontend / web developer' },
  { name: 'Sam', role: 'UI/UX Designer' },
  { name: 'Will', role: 'QA Tester' },
  { name: 'Eve', role: 'Evals' },
  { name: 'ML Carr', role: 'ML Engineer' },
  { name: 'Hans', role: 'Infrastructure Engineer' },
  { name: 'Humphrey', role: 'Orchestration' },
  { name: 'Howard', role: 'Operator gates' },
] as const;

export function laneById(id: LaneId): LaneDef {
  return LANES.find((l) => l.id === id)!;
}

export function projectById(id: string): FactoryProject | undefined {
  return SOFTWARE_FACTORY_PROJECTS.find((p) => p.id === id);
}
