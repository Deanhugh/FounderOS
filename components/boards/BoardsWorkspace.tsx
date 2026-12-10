'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { PencilLine, Plus, Trash2 } from 'lucide-react';
import { GDialog, GEmpty } from '@/components/g';
import { BoardEditor } from '@/components/boards/BoardEditor';
import type { BoardListItem, BoardsStatus } from '@/lib/boards/store';

type Props = {
  status: BoardsStatus;
  initialBoards: BoardListItem[];
  rulesSource: 'vault' | 'default';
  listError?: string;
};

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

async function call(url: string, init: RequestInit): Promise<{ ok: boolean; error?: string; name?: string }> {
  const res = await fetch(url, { ...init, headers: { 'content-type': 'application/json' } });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; name?: string };
  return { ok: res.ok && body.ok === true, error: body.error, name: body.name };
}

/** /boards: the board list, or one open board (?b=name) with the agent beside it. */
export function BoardsWorkspace({ status, initialBoards, rulesSource, listError }: Props) {
  const router = useRouter();
  const pathname = usePathname() ?? '/boards';
  const params = useSearchParams();
  const open = params?.get('b') ?? null;
  const [boards, setBoards] = useState(initialBoards);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(listError ?? null);
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch('/api/boards', { cache: 'no-store' });
    const body = (await res.json().catch(() => ({}))) as { boards?: BoardListItem[]; error?: string };
    if (body.boards) setBoards(body.boards);
    else if (body.error) setError(body.error);
  }, []);

  useEffect(() => {
    if (!open && status.enabled) void refresh();
  }, [open, status.enabled, refresh]);

  const go = (name: string | null) => router.push(name ? pathname + '?b=' + encodeURIComponent(name) : pathname);

  if (!status.enabled) {
    return (
      <div className="mx-auto mt-10 max-w-[560px]" data-boards-disabled="">
        <GEmpty kind="unconfigured" title="Boards are off" body={status.detail} setupHref="/integrations#obsidian" setupHint="OBSIDIAN_VAULT and OBSIDIAN_BOARDS_DIR" />
      </div>
    );
  }

  if (open) return <BoardEditor key={open} name={open} onBack={() => go(null)} rulesSource={rulesSource} />;

  async function create() {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    setError(null);
    const r = await call('/api/boards', { method: 'POST', body: JSON.stringify({ name }) });
    setBusy(false);
    if (!r.ok || !r.name) return setError(r.error ?? 'The board could not be created.');
    setNewName('');
    go(r.name);
  }

  async function rename() {
    if (!renaming || !renaming.to.trim()) return;
    setBusy(true);
    const r = await call('/api/boards/file?name=' + encodeURIComponent(renaming.from), { method: 'PATCH', body: JSON.stringify({ to: renaming.to.trim() }) });
    setBusy(false);
    if (!r.ok) return setError(r.error ?? 'The board could not be renamed.');
    setRenaming(null);
    void refresh();
  }

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    const r = await call('/api/boards/file?name=' + encodeURIComponent(deleting), { method: 'DELETE' });
    setBusy(false);
    setDeleting(null);
    if (!r.ok) return setError(r.error ?? 'The board could not be deleted.');
    void refresh();
  }

  return (
    <div className="mx-auto w-full max-w-[860px] px-1 py-4" data-boards-list="">
      <h1 className="text-[20px] font-medium text-os-text">Boards</h1>
      <p className="mt-1 text-[12.5px] text-os-dim">
        Whiteboards for planning videos. {status.detail} They open in Obsidian with the Excalidraw plugin.
      </p>
      <form
        className="mt-4 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New board name, for example Obsidian beginners guide"
          aria-label="New board name"
          className="min-w-[280px] flex-1 rounded-md-t border border-os-border bg-transparent px-3 py-2 text-[13px] text-os-text outline-none"
          disabled={busy}
        />
        <button type="submit" className="c-btn inline-flex items-center gap-1.5" disabled={busy || !newName.trim()}>
          <Plus size={14} strokeWidth={1.75} aria-hidden />
          New board
        </button>
      </form>
      {error && (
        <p className="mt-2 text-[12.5px] text-os-dim" role="alert">
          {error}
        </p>
      )}
      <ul className="mt-4 divide-y divide-os-border rounded-lg-t border border-os-border bg-os-surface">
        {boards.length === 0 && <li className="px-4 py-6 text-[12.5px] text-os-dim">No boards yet. Name one above to start.</li>}
        {boards.map((b) => (
          <li key={b.name} className="flex flex-wrap items-center gap-3 px-4 py-3" data-board-row={b.name}>
            {renaming?.from === b.name ? (
              <form
                className="flex flex-1 items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void rename();
                }}
              >
                <input
                  autoFocus
                  value={renaming.to}
                  onChange={(e) => setRenaming({ from: b.name, to: e.target.value })}
                  aria-label="New name"
                  className="flex-1 rounded-md-t border border-os-border bg-transparent px-2 py-1.5 text-[13px] text-os-text outline-none"
                />
                <button type="submit" className="c-btn" disabled={busy || !renaming.to.trim()}>
                  Save
                </button>
                <button type="button" className="c-btn" onClick={() => setRenaming(null)}>
                  Cancel
                </button>
              </form>
            ) : (
              <>
                <button type="button" className="flex-1 text-left" onClick={() => go(b.name)}>
                  <span className="block text-[13.5px] text-os-text">{b.name}</span>
                  <span className="block text-[11.5px] text-os-dim">
                    {b.path} · {when(b.updatedAt)}
                  </span>
                </button>
                <button type="button" className="c-btn inline-flex items-center gap-1" onClick={() => setRenaming({ from: b.name, to: b.name })} aria-label={'Rename ' + b.name}>
                  <PencilLine size={13} strokeWidth={1.75} aria-hidden />
                  Rename
                </button>
                <button type="button" className="c-btn inline-flex items-center gap-1" onClick={() => setDeleting(b.name)} aria-label={'Delete ' + b.name}>
                  <Trash2 size={13} strokeWidth={1.75} aria-hidden />
                  Delete
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <GDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={'Delete ' + (deleting ?? '') + '?'}
        confirmLabel="Delete board"
        onConfirm={() => void remove()}
        tone="danger"
        busy={busy}
      >
        <p className="text-[12.5px] text-os-dim">The board file is removed from your vault. Images it used stay in the assets folder.</p>
      </GDialog>
    </div>
  );
}
