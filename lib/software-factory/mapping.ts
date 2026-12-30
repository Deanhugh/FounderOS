/**
 * Linear state to lane, PR/issue matching, and project filter.
 * Pure functions: tests cover these without hitting the network.
 */
import {
  LABEL_TO_LANE,
  LANES,
  SOFTWARE_FACTORY_PROJECTS,
  STATE_NAME_TO_LANE,
  STATE_TYPE_TO_LANE,
} from '@/lib/software-factory/config';
import type {
  CiStatus,
  FactoryCard,
  FactoryProject,
  GithubPrInput,
  LaneId,
  LinearIssueInput,
  LinearStateType,
} from '@/lib/software-factory/types';

const ISSUE_KEY_RE = /\b([A-Z][A-Z0-9]{1,9}-\d+)\b/g;

export function normalizeLabel(label: string): string {
  return label.trim().toLowerCase();
}

export function mapLinearStateToLane(
  stateName: string,
  stateType: string,
  labels: readonly string[] = [],
): LaneId | 'hidden' {
  const type = stateType.trim().toLowerCase();
  if (type === 'canceled' || type === 'cancelled') return 'hidden';

  const names = labels.map(normalizeLabel);
  for (const rule of LABEL_TO_LANE) {
    if (names.includes(rule.label)) return rule.lane;
  }

  const named = STATE_NAME_TO_LANE[stateName.trim().toLowerCase()];
  if (named) return named;

  if (type in STATE_TYPE_TO_LANE) return STATE_TYPE_TO_LANE[type as LinearStateType];
  return 'intake';
}

/** Overlay an open PR onto the Linear lane. Done/canceled stay put. */
export function overlayPrLane(lane: LaneId | 'hidden', pr: GithubPrInput | null): LaneId | 'hidden' {
  if (lane === 'hidden' || !pr || pr.state !== 'open') return lane;
  if (lane === 'launch' || lane === 'retro') return lane;
  if (pr.draft || pr.ci === 'pending' || pr.ci === 'failing' || pr.ci === 'none') return 'qa';
  if (pr.ci === 'passing' && !pr.draft) return 'review';
  return lane;
}

export function extractIssueKeys(...parts: (string | null | undefined)[]): string[] {
  const found = new Set<string>();
  for (const part of parts) {
    if (!part) continue;
    const upper = part.toUpperCase();
    for (const match of upper.matchAll(ISSUE_KEY_RE)) found.add(match[1]);
  }
  return [...found];
}

export function matchPrToIssue(pr: GithubPrInput, issue: LinearIssueInput): boolean {
  const keys = extractIssueKeys(pr.title, pr.body, pr.branch);
  return keys.includes(issue.identifier.toUpperCase());
}

export function matchPrsToIssues(prs: GithubPrInput[], issues: LinearIssueInput[]): Map<string, GithubPrInput> {
  const byIssue = new Map<string, GithubPrInput>();
  for (const issue of issues) {
    const hit = prs.find((pr) => pr.state === 'open' && matchPrToIssue(pr, issue));
    if (hit) byIssue.set(issue.id, hit);
  }
  return byIssue;
}

export function repoSlug(repo: string): string {
  const trimmed = repo.trim();
  const slash = trimmed.lastIndexOf('/');
  return (slash >= 0 ? trimmed.slice(slash + 1) : trimmed).toLowerCase();
}

export function projectForRepo(repo: string, projects: FactoryProject[] = SOFTWARE_FACTORY_PROJECTS): FactoryProject | null {
  const slug = repoSlug(repo);
  return projects.find((p) => p.repos.some((r) => repoSlug(r) === slug)) ?? null;
}

export function projectForIssue(
  issue: LinearIssueInput,
  projects: FactoryProject[] = SOFTWARE_FACTORY_PROJECTS,
): FactoryProject | null {
  const projectName = issue.projectName?.trim().toLowerCase() ?? '';
  if (projectName) {
    const byName = projects.find((p) => p.linearProjects.some((n) => n.toLowerCase() === projectName) || p.name.toLowerCase() === projectName);
    if (byName) return byName;
  }
  const prefix = issue.identifier.split('-')[0]?.toUpperCase() ?? '';
  if (prefix) {
    const byKey = projects.find((p) => p.linearKeys.some((k) => k.toUpperCase() === prefix));
    if (byKey) return byKey;
  }
  if (issue.teamKey) {
    const byTeam = projects.find((p) => p.linearKeys.some((k) => k.toUpperCase() === issue.teamKey!.toUpperCase()));
    if (byTeam) return byTeam;
  }
  return null;
}

export function filterCardsByProject(cards: FactoryCard[], projectId: string | null | undefined): FactoryCard[] {
  if (!projectId || projectId === 'all') return cards;
  return cards.filter((c) => c.projectId === projectId);
}

export function countsByLane(cards: FactoryCard[]): Record<LaneId, number> {
  const counts = Object.fromEntries(LANES.map((l) => [l.id, 0])) as Record<LaneId, number>;
  for (const card of cards) counts[card.lane] += 1;
  return counts;
}

export function ciFromChecks(conclusions: { status: string; conclusion: string | null }[]): CiStatus {
  if (conclusions.length === 0) return 'none';
  const pending = conclusions.some((c) => c.status !== 'completed' || c.conclusion == null);
  if (pending) return 'pending';
  const failing = conclusions.some((c) => {
    const v = (c.conclusion ?? '').toLowerCase();
    return v === 'failure' || v === 'timed_out' || v === 'cancelled' || v === 'action_required' || v === 'startup_failure';
  });
  if (failing) return 'failing';
  const passing = conclusions.every((c) => {
    const v = (c.conclusion ?? '').toLowerCase();
    return v === 'success' || v === 'neutral' || v === 'skipped';
  });
  return passing ? 'passing' : 'pending';
}

export function cardFromIssue(
  issue: LinearIssueInput,
  pr: GithubPrInput | null,
  projects: FactoryProject[] = SOFTWARE_FACTORY_PROJECTS,
): FactoryCard | null {
  const mapped = mapLinearStateToLane(issue.stateName, issue.stateType, issue.labels);
  const lane = overlayPrLane(mapped, pr);
  if (lane === 'hidden') return null;
  const project = projectForIssue(issue, projects) ?? (pr ? projectForRepo(pr.repo, projects) : null);
  return {
    id: issue.id,
    title: issue.title,
    projectId: project?.id ?? 'unmapped',
    projectName: project?.name ?? issue.projectName ?? 'Unmapped',
    repo: pr?.repo ?? project?.repos[0] ?? null,
    assignee: issue.assignee,
    lane,
    linearId: issue.identifier,
    linearUrl: issue.url,
    prUrl: pr?.url ?? null,
    prNumber: pr?.number ?? null,
    ci: pr?.ci ?? 'none',
    labels: issue.labels,
  };
}

export function cardFromUnmatchedPr(
  pr: GithubPrInput,
  projects: FactoryProject[] = SOFTWARE_FACTORY_PROJECTS,
): FactoryCard | null {
  if (pr.state !== 'open') return null;
  const lane = overlayPrLane('build', pr);
  if (lane === 'hidden') return null;
  const project = projectForRepo(pr.repo, projects);
  return {
    id: `pr:${pr.repo}#${pr.number}`,
    title: pr.title,
    projectId: project?.id ?? 'unmapped',
    projectName: project?.name ?? 'Unmapped',
    repo: pr.repo,
    assignee: null,
    lane,
    linearId: extractIssueKeys(pr.title, pr.body, pr.branch)[0] ?? null,
    linearUrl: null,
    prUrl: pr.url,
    prNumber: pr.number,
    ci: pr.ci,
    labels: [],
  };
}
