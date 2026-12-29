import type { ConnectorStatus } from '@/lib/connectors/types';
import { linearApiKey } from '@/lib/software-factory/linear';

export async function linearStatus(): Promise<ConnectorStatus> {
  const key = linearApiKey();
  if (!key) {
    return {
      id: 'linear',
      name: 'Linear',
      kind: 'developer',
      state: 'not_configured',
      detail: 'Set LINEAR_API_KEY (read-only) in .env.local. The Software Factory board uses Linear as the system of record.',
    };
  }
  try {
    const res = await fetch('https://api.linear.app/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: key },
      body: JSON.stringify({ query: '{ viewer { name } }' }),
    });
    if (!res.ok) {
      return { id: 'linear', name: 'Linear', kind: 'developer', state: 'error', detail: `Linear answered ${res.status}` };
    }
    const json = (await res.json()) as { data?: { viewer?: { name?: string } }; errors?: { message?: string }[] };
    if (json.errors?.length) {
      return { id: 'linear', name: 'Linear', kind: 'developer', state: 'error', detail: json.errors[0]?.message ?? 'Linear auth failed' };
    }
    return {
      id: 'linear',
      name: 'Linear',
      kind: 'developer',
      state: 'connected',
      detail: `Connected as ${json.data?.viewer?.name ?? 'Linear user'}`,
    };
  } catch (err) {
    return {
      id: 'linear',
      name: 'Linear',
      kind: 'developer',
      state: 'error',
      detail: err instanceof Error ? err.message : String(err),
    };
  }
}
