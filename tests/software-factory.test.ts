import { describe, expect, test } from 'vitest';
import {
  cardFromIssue,
  ciFromChecks,
  extractIssueKeys,
  filterCardsByProject,
  mapLinearStateToLane,
  matchPrToIssue,
  matchPrsToIssues,
  overlayPrLane,
  projectForIssue,
  projectForRepo,
} from '@/lib/software-factory/mapping';
import { SAMPLE_CARDS } from '@/lib/software-factory/sample';
import { AUTO_MERGE, LANES, SOFTWARE_FACTORY_PROJECTS } from '@/lib/software-factory/config';
import type { GithubPrInput, LinearIssueInput } from '@/lib/software-factory/types';

const issue = (over: Partial<LinearIssueInput> = {}): LinearIssueInput => ({
  id: 'iss-1',
  identifier: 'FOS-12',
  title: 'Lane board',
  url: 'https://linear.app/example/issue/FOS-12',
  stateName: 'Todo',
  stateType: 'unstarted',
  assignee: 'Ken',
  projectName: 'FounderOS',
  labels: [],
  teamKey: 'FOS',
  ...over,
});

const pr = (over: Partial<GithubPrInput> = {}): GithubPrInput => ({
  number: 9,
  title: 'FOS-12 lane board',
  body: 'Fixes FOS-12',
  url: 'https://github.com/Deanhugh/FounderOS/pull/9',
  branch: 'cursor/fos-12-lanes',
  repo: 'Deanhugh/FounderOS',
  draft: false,
  state: 'open',
  headSha: 'abc123',
  ci: 'passing',
  ...over,
});

describe('Linear state to lane', () => {
  test('default workflow names map as specified', () => {
    expect(mapLinearStateToLane('Backlog', 'backlog')).toBe('intake');
    expect(mapLinearStateToLane('Triage', 'triage')).toBe('intake');
    expect(mapLinearStateToLane('Todo', 'unstarted')).toBe('ticketing');
    expect(mapLinearStateToLane('In Progress', 'started')).toBe('build');
    expect(mapLinearStateToLane('In Review', 'started')).toBe('review');
    expect(mapLinearStateToLane('Done', 'completed')).toBe('launch');
    expect(mapLinearStateToLane('Canceled', 'canceled')).toBe('hidden');
  });

  test('labels override the Linear state', () => {
    expect(mapLinearStateToLane('In Progress', 'started', ['discovery'])).toBe('discovery');
    expect(mapLinearStateToLane('Todo', 'unstarted', ['spec'])).toBe('spec');
    expect(mapLinearStateToLane('In Progress', 'started', ['qa'])).toBe('qa');
    expect(mapLinearStateToLane('In Progress', 'started', ['blocked'])).toBe('blocked');
    expect(mapLinearStateToLane('Todo', 'unstarted', ['budget'])).toBe('budget');
  });

  test('canceled stays hidden even with a label', () => {
    expect(mapLinearStateToLane('Canceled', 'canceled', ['blocked'])).toBe('hidden');
  });

  test('custom state names fall back to Linear state type', () => {
    expect(mapLinearStateToLane('Ready for work', 'unstarted')).toBe('ticketing');
    expect(mapLinearStateToLane('Doing', 'started')).toBe('build');
  });
});

describe('PR overlay and CI', () => {
  test('draft or running checks move the card to Verification / QA', () => {
    expect(overlayPrLane('build', pr({ draft: true, ci: 'passing' }))).toBe('qa');
    expect(overlayPrLane('build', pr({ ci: 'pending' }))).toBe('qa');
    expect(overlayPrLane('build', pr({ ci: 'failing' }))).toBe('qa');
  });

  test('passing checks on a ready PR move the card to Review', () => {
    expect(overlayPrLane('build', pr({ draft: false, ci: 'passing' }))).toBe('review');
  });

  test('ciFromChecks reads the head commit conclusions', () => {
    expect(ciFromChecks([])).toBe('none');
    expect(ciFromChecks([{ status: 'in_progress', conclusion: null }])).toBe('pending');
    expect(ciFromChecks([{ status: 'completed', conclusion: 'failure' }])).toBe('failing');
    expect(ciFromChecks([{ status: 'completed', conclusion: 'success' }])).toBe('passing');
  });
});

describe('PR / issue matching', () => {
  test('matches Linear keys in title, body, or branch', () => {
    expect(extractIssueKeys('FOS-12 lane board', '', '')).toEqual(['FOS-12']);
    expect(matchPrToIssue(pr(), issue())).toBe(true);
    expect(matchPrToIssue(pr({ title: 'unrelated', body: '', branch: 'feat/fos-12-board' }), issue())).toBe(true);
    expect(matchPrToIssue(pr({ title: 'no key', body: 'see OP-3', branch: 'feat/x' }), issue())).toBe(false);
  });

  test('matchPrsToIssues binds the first open PR for each issue', () => {
    const map = matchPrsToIssues([pr(), pr({ number: 10, title: 'OP-3 other', body: '', branch: 'op-3' })], [issue()]);
    expect(map.get('iss-1')?.number).toBe(9);
  });
});

describe('project filter and repo mapping', () => {
  test('default projects are the six named boards', () => {
    expect(SOFTWARE_FACTORY_PROJECTS.map((p) => p.name)).toEqual([
      'Orbit Prism',
      'FounderOS',
      'Command Center',
      'Contouron',
      'Inherent Light',
      'Orbit Prism OS',
    ]);
  });

  test('repo and Linear project map onto FounderOS', () => {
    expect(projectForRepo('Deanhugh/FounderOS')?.id).toBe('founderos');
    expect(projectForIssue(issue())?.id).toBe('founderos');
    expect(projectForIssue(issue({ identifier: 'OP-3', projectName: 'Orbit Prism', teamKey: 'OP' }))?.id).toBe('orbit-prism');
  });

  test('filterCardsByProject keeps All and one project', () => {
    expect(filterCardsByProject(SAMPLE_CARDS, 'all')).toHaveLength(SAMPLE_CARDS.length);
    const fos = filterCardsByProject(SAMPLE_CARDS, 'founderos');
    expect(fos.length).toBeGreaterThan(0);
    expect(fos.every((c) => c.projectId === 'founderos')).toBe(true);
    expect(filterCardsByProject(SAMPLE_CARDS, 'founderos').some((c) => c.projectId === 'orbit-prism')).toBe(false);
  });

  test('cardFromIssue hides canceled work and attaches a matched PR', () => {
    expect(cardFromIssue(issue({ stateName: 'Canceled', stateType: 'canceled' }), null)).toBeNull();
    const card = cardFromIssue(issue({ stateName: 'In Progress', stateType: 'started' }), pr({ ci: 'passing', draft: false }));
    expect(card?.lane).toBe('review');
    expect(card?.prNumber).toBe(9);
    expect(card?.projectId).toBe('founderos');
  });
});

describe('factory config', () => {
  test('lanes include both Howard gates and Blocked', () => {
    expect(LANES.map((l) => l.id)).toEqual([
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
    ]);
    expect(LANES.filter((l) => l.howardGate).map((l) => l.id)).toEqual(['budget', 'review']);
  });

  test('auto-merge stays off by default', () => {
    expect(AUTO_MERGE.enabled).toBe(false);
    expect(AUTO_MERGE.revertMinutes).toBe(60);
  });
});

describe('sample board loader', () => {
  test('no keys returns labelled sample data', async () => {
    const { loadSoftwareFactoryBoard } = await import('@/lib/software-factory/load');
    const board = await loadSoftwareFactoryBoard({ sample: true, project: 'founderos' });
    expect(board.source).toBe('sample');
    expect(board.banner).toMatch(/Example data/);
    expect(board.cards.every((c) => c.projectId === 'founderos')).toBe(true);
    expect(board.lanes).toHaveLength(11);
  });
});
