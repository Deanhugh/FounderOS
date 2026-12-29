import { isFilming } from '@/lib/demo-mode';
import { AUTO_MERGE, LANES, SAMPLE_BANNER, SOFTWARE_FACTORY_PROJECTS } from '@/lib/software-factory/config';
import { fetchGithubPulls, githubToken } from '@/lib/software-factory/github';
import { fetchLinearIssues, linearApiKey } from '@/lib/software-factory/linear';
import {
  cardFromIssue,
  cardFromUnmatchedPr,
  countsByLane,
  filterCardsByProject,
  matchPrsToIssues,
} from '@/lib/software-factory/mapping';
import { SAMPLE_CARDS } from '@/lib/software-factory/sample';
import type { FactoryBoardPayload, FactoryCard, SourceState } from '@/lib/software-factory/types';

export type LoadOpts = {
  project?: string | null;
  sample?: boolean;
  fetchImpl?: typeof fetch;
};

function payload(
  cards: FactoryCard[],
  source: FactoryBoardPayload['source'],
  banner: string | null,
  sources: SourceState,
  project?: string | null,
): FactoryBoardPayload {
  const filtered = filterCardsByProject(cards, project);
  return {
    ok: true,
    source,
    banner,
    syncedAt: new Date().toISOString(),
    projects: SOFTWARE_FACTORY_PROJECTS.map((p) => ({ id: p.id, name: p.name })),
    lanes: LANES,
    cards: filtered,
    counts: countsByLane(filtered),
    sources,
    autoMerge: { enabled: AUTO_MERGE.enabled, revertMinutes: AUTO_MERGE.revertMinutes },
  };
}

function sampleSources(): SourceState {
  return {
    linear: linearApiKey() ? 'live' : 'missing',
    github: githubToken() ? 'live' : 'missing',
    linearDetail: linearApiKey() ? 'Key present' : 'LINEAR_API_KEY is not set',
    githubDetail: githubToken() ? 'Token present' : 'GITHUB_TOKEN is not set',
  };
}

export async function loadSoftwareFactoryBoard(opts: LoadOpts = {}): Promise<FactoryBoardPayload> {
  const wantSample = Boolean(opts.sample) || isFilming();
  const linearKey = linearApiKey();
  const ghToken = githubToken();

  if (wantSample || (!linearKey && !ghToken)) {
    return payload(SAMPLE_CARDS, 'sample', SAMPLE_BANNER, sampleSources(), opts.project);
  }

  const fetchImpl = opts.fetchImpl ?? fetch;
  const sources: SourceState = {
    linear: linearKey ? 'live' : 'missing',
    github: ghToken ? 'live' : 'missing',
    linearDetail: linearKey ? 'Reading Linear' : 'LINEAR_API_KEY is not set',
    githubDetail: ghToken ? 'Reading GitHub' : 'GITHUB_TOKEN is not set',
  };

  const issues = linearKey ? await fetchLinearIssues(linearKey, fetchImpl) : { issues: [], error: null };
  const pulls = ghToken ? await fetchGithubPulls(ghToken, fetchImpl) : { pulls: [], error: null };

  if (issues.error) {
    sources.linear = 'error';
    sources.linearDetail = issues.error;
  } else if (linearKey) {
    sources.linearDetail = `${issues.issues.length} issues`;
  }
  if (pulls.error) {
    sources.github = ghToken && pulls.pulls.length === 0 ? 'error' : sources.github;
    sources.githubDetail = pulls.error;
  } else if (ghToken) {
    sources.githubDetail = `${pulls.pulls.length} open pull requests`;
  }

  if (linearKey && issues.error && (!ghToken || pulls.pulls.length === 0) && issues.issues.length === 0) {
    return payload(SAMPLE_CARDS, 'sample', `${SAMPLE_BANNER} Live reads failed.`, sources, opts.project);
  }

  const matched = matchPrsToIssues(pulls.pulls, issues.issues);
  const usedPr = new Set([...matched.values()].map((p) => `${p.repo}#${p.number}`));
  const cards: FactoryCard[] = [];
  for (const issue of issues.issues) {
    const card = cardFromIssue(issue, matched.get(issue.id) ?? null);
    if (card) cards.push(card);
  }
  for (const pr of pulls.pulls) {
    if (usedPr.has(`${pr.repo}#${pr.number}`)) continue;
    const card = cardFromUnmatchedPr(pr);
    if (card) cards.push(card);
  }

  const liveBoth = sources.linear === 'live' && sources.github === 'live';
  const source: FactoryBoardPayload['source'] = liveBoth ? 'live' : 'partial';
  const banner =
    source === 'partial'
      ? 'Partial live board. A missing Linear or GitHub key leaves that side empty.'
      : null;
  return payload(cards, source, banner, sources, opts.project);
}
