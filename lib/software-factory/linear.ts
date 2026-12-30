import { resolveCred } from '@/lib/creds';
import type { LinearIssueInput, LinearStateType } from '@/lib/software-factory/types';

export function linearApiKey(): string | undefined {
  return resolveCred('LINEAR_API_KEY', []);
}

const QUERY = `
query SoftwareFactoryIssues {
  issues(first: 100, filter: { state: { type: { neq: "canceled" } } }) {
    nodes {
      id
      identifier
      title
      url
      state { name type }
      assignee { displayName name }
      project { name }
      labels { nodes { name } }
      team { key }
    }
  }
}
`;

type LinearNode = {
  id: string;
  identifier: string;
  title: string;
  url: string;
  state?: { name?: string; type?: string } | null;
  assignee?: { displayName?: string; name?: string } | null;
  project?: { name?: string } | null;
  labels?: { nodes?: { name?: string }[] } | null;
  team?: { key?: string } | null;
};

function asStateType(raw: string | undefined): LinearStateType | string {
  const v = (raw ?? '').toLowerCase();
  if (v === 'triage' || v === 'backlog' || v === 'unstarted' || v === 'started' || v === 'completed' || v === 'canceled') {
    return v;
  }
  return v || 'backlog';
}

export function parseLinearIssues(payload: unknown): LinearIssueInput[] {
  const nodes = (payload as { data?: { issues?: { nodes?: LinearNode[] } } })?.data?.issues?.nodes;
  if (!Array.isArray(nodes)) return [];
  return nodes.map((n) => ({
    id: n.id,
    identifier: n.identifier,
    title: n.title,
    url: n.url,
    stateName: n.state?.name ?? 'Backlog',
    stateType: asStateType(n.state?.type),
    assignee: n.assignee?.displayName || n.assignee?.name || null,
    projectName: n.project?.name ?? null,
    labels: (n.labels?.nodes ?? []).map((l) => l.name ?? '').filter(Boolean),
    teamKey: n.team?.key ?? null,
  }));
}

export async function fetchLinearIssues(
  key: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ issues: LinearIssueInput[]; error: string | null }> {
  try {
    const res = await fetchImpl('https://api.linear.app/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: key,
      },
      body: JSON.stringify({ query: QUERY }),
    });
    if (!res.ok) return { issues: [], error: `Linear answered ${res.status}` };
    const json = (await res.json()) as { errors?: { message?: string }[] };
    if (json.errors?.length) return { issues: [], error: json.errors[0]?.message ?? 'Linear query failed' };
    return { issues: parseLinearIssues(json), error: null };
  } catch (err) {
    return { issues: [], error: err instanceof Error ? err.message : String(err) };
  }
}
