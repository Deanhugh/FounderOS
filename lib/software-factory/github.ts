import { resolveCred } from '@/lib/creds';
import { SOFTWARE_FACTORY_PROJECTS } from '@/lib/software-factory/config';
import { ciFromChecks } from '@/lib/software-factory/mapping';
import type { GithubPrInput } from '@/lib/software-factory/types';

export function githubToken(): string | undefined {
  return resolveCred('GITHUB_TOKEN', []);
}

export function githubOwner(): string | undefined {
  return resolveCred('SOFTWARE_FACTORY_GITHUB_OWNER', []) ?? resolveCred('GITHUB_OWNER', []);
}

export function configuredRepos(): { owner: string; repo: string }[] {
  const owner = githubOwner();
  if (!owner) return [];
  const repos = new Set<string>();
  for (const project of SOFTWARE_FACTORY_PROJECTS) {
    for (const repo of project.repos) repos.add(repo);
  }
  return [...repos].map((repo) => ({ owner, repo }));
}

type GhPr = {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  draft: boolean;
  state: string;
  head?: { ref?: string; sha?: string };
};

type GhCheck = { status: string; conclusion: string | null };

async function ghGet(url: string, token: string, fetchImpl: typeof fetch): Promise<unknown> {
  const res = await fetchImpl(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${url}`);
  return res.json();
}

async function ciForSha(
  owner: string,
  repo: string,
  sha: string,
  token: string,
  fetchImpl: typeof fetch,
): Promise<GithubPrInput['ci']> {
  try {
    const json = (await ghGet(
      `https://api.github.com/repos/${owner}/${repo}/commits/${sha}/check-runs?per_page=100`,
      token,
      fetchImpl,
    )) as { check_runs?: GhCheck[] };
    return ciFromChecks(json.check_runs ?? []);
  } catch {
    try {
      const status = (await ghGet(
        `https://api.github.com/repos/${owner}/${repo}/commits/${sha}/status`,
        token,
        fetchImpl,
      )) as { state?: string };
      if (status.state === 'success') return 'passing';
      if (status.state === 'failure' || status.state === 'error') return 'failing';
      return 'pending';
    } catch {
      return 'none';
    }
  }
}

export async function fetchGithubPulls(
  token: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ pulls: GithubPrInput[]; error: string | null }> {
  const repos = configuredRepos();
  if (repos.length === 0) {
    return { pulls: [], error: 'Set SOFTWARE_FACTORY_GITHUB_OWNER so the board knows which GitHub owner to read.' };
  }
  const pulls: GithubPrInput[] = [];
  const errors: string[] = [];
  for (const { owner, repo } of repos) {
    try {
      const list = (await ghGet(
        `https://api.github.com/repos/${owner}/${repo}/pulls?state=open&per_page=50`,
        token,
        fetchImpl,
      )) as GhPr[];
      if (!Array.isArray(list)) continue;
      for (const pr of list) {
        const sha = pr.head?.sha ?? '';
        const ci = sha ? await ciForSha(owner, repo, sha, token, fetchImpl) : 'none';
        pulls.push({
          number: pr.number,
          title: pr.title,
          body: pr.body ?? '',
          url: pr.html_url,
          branch: pr.head?.ref ?? '',
          repo: `${owner}/${repo}`,
          draft: Boolean(pr.draft),
          state: pr.state === 'closed' ? 'closed' : 'open',
          headSha: sha,
          ci,
        });
      }
    } catch (err) {
      errors.push(`${owner}/${repo}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { pulls, error: errors.length ? errors.join('; ') : null };
}
