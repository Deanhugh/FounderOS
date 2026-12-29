import type { ConnectorStatus } from '@/lib/connectors/types';
import { githubToken } from '@/lib/software-factory/github';

export async function githubStatus(): Promise<ConnectorStatus> {
  const token = githubToken();
  if (!token) {
    return {
      id: 'github',
      name: 'GitHub',
      kind: 'developer',
      state: 'not_configured',
      detail: 'Set GITHUB_TOKEN (read pull requests and checks) in .env.local. Content Lab Radar can use the same token.',
    };
  }
  try {
    const res = await fetch('https://api.github.com/user', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (!res.ok) {
      return { id: 'github', name: 'GitHub', kind: 'developer', state: 'error', detail: `GitHub answered ${res.status}` };
    }
    const json = (await res.json()) as { login?: string };
    return {
      id: 'github',
      name: 'GitHub',
      kind: 'developer',
      state: 'connected',
      detail: `Connected as ${json.login ?? 'GitHub user'}`,
    };
  } catch (err) {
    return {
      id: 'github',
      name: 'GitHub',
      kind: 'developer',
      state: 'error',
      detail: err instanceof Error ? err.message : String(err),
    };
  }
}
