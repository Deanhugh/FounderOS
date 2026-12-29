import { SOFTWARE_FACTORY_PROJECTS } from '@/lib/software-factory/config';
import type { FactoryCard, LaneId } from '@/lib/software-factory/types';

const PROJECTS = SOFTWARE_FACTORY_PROJECTS;

function card(
  n: number,
  title: string,
  projectIndex: number,
  lane: LaneId,
  assignee: string,
  extra: Partial<FactoryCard> = {},
): FactoryCard {
  const project = PROJECTS[projectIndex % PROJECTS.length];
  const key = project.linearKeys[0];
  return {
    id: `sample-${n}`,
    title,
    projectId: project.id,
    projectName: project.name,
    repo: project.repos[0],
    assignee,
    lane,
    linearId: `${key}-${100 + n}`,
    linearUrl: `https://linear.app/example/issue/${key}-${100 + n}`,
    prUrl: extra.prUrl ?? null,
    prNumber: extra.prNumber ?? null,
    ci: extra.ci ?? 'none',
    labels: extra.labels ?? [],
    ...extra,
  };
}

/** Clearly labelled example cards covering every lane and every default project. */
export const SAMPLE_CARDS: FactoryCard[] = [
  card(1, 'Collect operator requests for Q1 planning', 0, 'intake', 'Ken'),
  card(2, 'Triage inbound FounderOS bugs', 1, 'intake', 'Ken'),
  card(3, 'Map Command Center data sources', 2, 'discovery', 'Sergey', { labels: ['discovery'] }),
  card(4, 'Contouron auth constraints', 3, 'discovery', 'Sergey', { labels: ['discovery'] }),
  card(5, 'Inherent Light onboarding spec', 4, 'spec', 'Sam', { labels: ['spec'] }),
  card(6, 'Orbit Prism OS navigation design', 5, 'spec', 'Marshall', { labels: ['design'] }),
  card(7, 'Approve Orbit Prism billing work', 0, 'budget', 'Howard', { labels: ['budget'] }),
  card(8, 'Approve FounderOS factory board spend', 1, 'budget', 'Howard', { labels: ['budget-approval'] }),
  card(9, 'Cut tickets for Command Center alerts', 2, 'ticketing', 'Ken'),
  card(10, 'Ticket Contouron export flow', 3, 'ticketing', 'Ken'),
  card(11, 'Build Inherent Light settings page', 4, 'build', 'Marshall'),
  card(12, 'Build Orbit Prism OS sync worker', 5, 'build', 'Sergey'),
  card(13, 'QA FounderOS lane board', 1, 'qa', 'Will', {
    prUrl: 'https://github.com/example/FounderOS/pull/42',
    prNumber: 42,
    ci: 'pending',
    labels: ['qa'],
  }),
  card(14, 'Eval Orbit Prism ranking change', 0, 'qa', 'Eve', {
    prUrl: 'https://github.com/example/orbit-prism/pull/18',
    prNumber: 18,
    ci: 'failing',
  }),
  card(15, 'Review Command Center deploy notes', 2, 'review', 'Howard', {
    prUrl: 'https://github.com/example/command-center/pull/7',
    prNumber: 7,
    ci: 'passing',
  }),
  card(16, 'Review Contouron copy pass', 3, 'review', 'Howard', {
    prUrl: 'https://github.com/example/contouron/pull/11',
    prNumber: 11,
    ci: 'passing',
  }),
  card(17, 'Launch Inherent Light docs site', 4, 'launch', 'Hans'),
  card(18, 'Launch Orbit Prism OS status page', 5, 'launch', 'Hans'),
  card(19, 'Retro on FounderOS GTM dashboards', 1, 'retro', 'Ken', { labels: ['retro'] }),
  card(20, 'Blocked: Orbit Prism vendor key missing', 0, 'blocked', 'Ken', { labels: ['blocked'] }),
  card(21, 'QA Command Center screenshot pack', 2, 'qa', 'Will', {
    prUrl: 'https://github.com/example/command-center/pull/9',
    prNumber: 9,
    ci: 'pending',
  }),
  card(22, 'Build ML Carr eval harness', 1, 'build', 'ML Carr'),
];
