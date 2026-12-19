/**
 * Read-only GTM run files from the Obsidian vault.
 *
 * Paths: gtm-runs/{buyer-signal,viral-monitor,icp-gate,local-business}/*.json
 * Same vault resolution and deny-list as lib/connectors/obsidian.ts.
 * Private folders such as keys/ are never entered. Symbolic links, files
 * over VAULT_MAX_BYTES, and names that are not a single safe .json stem
 * are skipped. Nothing here writes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isVaultRelDenied, resolveVaultPath, VAULT_MAX_BYTES } from '@/lib/connectors/obsidian';
import { isInside } from '@/lib/connectors/obsidian-write';
import { GTM_KINDS, RUN_SCHEMAS, type GtmKind, type GtmRun, type RunListItem } from '@/lib/gtm/schema';

export const GTM_RUNS_DIR = 'gtm-runs';

const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.json$/;

export type VaultGtmStatus = {
  configured: boolean;
  detail: string;
};

function extraExclude(env: NodeJS.ProcessEnv): string {
  return env.OBSIDIAN_EXCLUDE ?? '';
}

export function gtmVaultStatus(env: NodeJS.ProcessEnv = process.env): VaultGtmStatus {
  const found = resolveVaultPath(env.OBSIDIAN_VAULT);
  if (!found.ok) return { configured: false, detail: found.detail };
  return { configured: true, detail: `Reading GTM runs from ${GTM_RUNS_DIR}/ in the connected vault.` };
}

function vaultRoot(env: NodeJS.ProcessEnv): string | null {
  const found = resolveVaultPath(env.OBSIDIAN_VAULT);
  if (!found.ok) return null;
  try {
    return fs.realpathSync(found.path);
  } catch {
    return null;
  }
}

function safeJoin(root: string, rel: string, extra: string): string | null {
  if (rel.includes('\0') || rel.includes('\\') || rel.split('/').some((p) => p === '..' || p.startsWith('.'))) return null;
  if (isVaultRelDenied(rel, extra) || isVaultRelDenied(`${rel}/`, extra)) return null;
  const full = path.resolve(root, rel);
  if (!isInside(root, full)) return null;
  return full;
}

function lstatNoLink(full: string): fs.Stats | null {
  try {
    const st = fs.lstatSync(full);
    if (st.isSymbolicLink()) return null;
    return st;
  } catch {
    return null;
  }
}

function kindDir(root: string, kind: GtmKind, extra: string): string | null {
  const rel = `${GTM_RUNS_DIR}/${kind}`;
  let cursor = root;
  for (const seg of rel.split('/')) {
    cursor = path.join(cursor, seg);
    const st = lstatNoLink(cursor);
    if (!st) return null;
    if (!st.isDirectory()) return null;
  }
  const allowed = safeJoin(root, rel, extra);
  if (!allowed) return null;
  return allowed;
}

function parseRun(kind: GtmKind, raw: unknown): GtmRun | null {
  const parsed = RUN_SCHEMAS[kind].safeParse(raw);
  return parsed.success ? (parsed.data as GtmRun) : null;
}

export function listGtmRuns(kind: GtmKind, env: NodeJS.ProcessEnv = process.env): { items: RunListItem[]; runs: GtmRun[] } {
  const root = vaultRoot(env);
  if (!root) return { items: [], runs: [] };
  const extra = extraExclude(env);
  const dir = kindDir(root, kind, extra);
  if (!dir) return { items: [], runs: [] };

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return { items: [], runs: [] };
  }

  const items: RunListItem[] = [];
  const runs: GtmRun[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !FILE_NAME.test(entry.name)) continue;
    const rel = `${GTM_RUNS_DIR}/${kind}/${entry.name}`;
    if (isVaultRelDenied(rel, extra)) continue;
    const full = path.join(dir, entry.name);
    const st = lstatNoLink(full);
    if (!st || !st.isFile() || st.size > VAULT_MAX_BYTES) continue;
    if (!isInside(root, full)) continue;
    let text: string;
    try {
      text = fs.readFileSync(full, 'utf8');
    } catch {
      continue;
    }
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      continue;
    }
    const run = parseRun(kind, json);
    if (!run || run.kind !== kind) continue;
    items.push({ id: run.id, label: run.label, ranAt: run.ranAt, path: rel });
    runs.push(run);
  }

  const order = items
    .map((item, i) => ({ item, run: runs[i]! }))
    .sort((a, b) => b.item.ranAt.localeCompare(a.item.ranAt) || a.item.id.localeCompare(b.item.id));
  return { items: order.map((x) => x.item), runs: order.map((x) => x.run) };
}

export function readGtmRun(kind: GtmKind, id: string | null | undefined, env: NodeJS.ProcessEnv = process.env): GtmRun | null {
  const { runs } = listGtmRuns(kind, env);
  if (runs.length === 0) return null;
  if (id) {
    const hit = runs.find((r) => r.id === id);
    if (hit) return hit;
  }
  return runs[0] ?? null;
}

export function isGtmKind(value: string): value is GtmKind {
  return (GTM_KINDS as readonly string[]).includes(value);
}
