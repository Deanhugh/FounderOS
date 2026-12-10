'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { BoardScene } from '@/lib/boards/format';
import { pickAppState } from '@/lib/boards/format';
import type { CanvasHandle } from '@/components/boards/ExcalidrawCanvas';
import { BoardAgentPanel } from '@/components/boards/BoardAgentPanel';

const ExcalidrawCanvas = dynamic(() => import('@/components/boards/ExcalidrawCanvas'), {
  ssr: false,
  loading: () => <p className="p-6 text-[12.5px] text-os-dim">Loading the whiteboard…</p>,
});

/** Quiet time after the last edit before the board is written to the vault. */
export const AUTOSAVE_MS = 1500;

type Loaded = { name: string; path: string; hash: string; scene: BoardScene; warnings: string[] };
type SaveState = { kind: 'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict'; message?: string };

function useTheme(): 'light' | 'dark' {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  useEffect(() => {
    const read = () => setTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return theme;
}

export function BoardEditor({ name, onBack, rulesSource }: { name: string; onBack: () => void; rulesSource: 'vault' | 'default' }) {
  const [board, setBoard] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: 'idle' });
  const [handle, setHandle] = useState<CanvasHandle | null>(null);
  const theme = useTheme();
  const hashRef = useRef<string | null>(null);
  const lastVersion = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const conflict = useRef(false);
  const handleRef = useRef<CanvasHandle | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    const res = await fetch('/api/boards/file?name=' + encodeURIComponent(name), { cache: 'no-store' });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; board?: Loaded; error?: string; detail?: string };
    if (!res.ok || !body.ok || !body.board) {
      setLoadError(body.error ?? body.detail ?? 'The board could not be opened.');
      return null;
    }
    hashRef.current = body.board.hash;
    return body.board;
  }, [name]);

  useEffect(() => {
    let live = true;
    void load().then((b) => {
      if (live && b) setBoard(b);
    });
    return () => {
      live = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load]);

  const doSave = useCallback(
    async (force = false) => {
      const h = handleRef.current;
      if (!h) return;
      if (conflict.current && !force) return;
      setSave({ kind: 'saving' });
      const snap = h.snapshot();
      const scene: BoardScene = { type: 'excalidraw', version: 2, source: '', elements: snap.elements.filter((e) => !e.isDeleted), appState: pickAppState(snap.appState), files: snap.files };
      const res = await fetch('/api/boards/file?name=' + encodeURIComponent(name), {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ scene, baseHash: hashRef.current, force }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; hash?: string; error?: string; warnings?: string[] };
      if (res.status === 409) {
        conflict.current = true;
        setSave({ kind: 'conflict', message: body.error ?? 'This board changed on disk since you opened it.' });
        return;
      }
      if (!res.ok || !body.ok || !body.hash) {
        setSave({ kind: 'error', message: body.error ?? 'The board could not be saved.' });
        return;
      }
      conflict.current = false;
      hashRef.current = body.hash;
      setSave({ kind: 'saved', message: body.warnings?.length ? body.warnings.join(' ') : undefined });
    },
    [name],
  );

  const onChange = useCallback(
    (version: string) => {
      if (lastVersion.current === null) {
        lastVersion.current = version; // the scene as loaded
        return;
      }
      if (version === lastVersion.current) return; // selection, scroll, zoom
      lastVersion.current = version;
      if (conflict.current) return;
      setSave({ kind: 'pending' });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void doSave(false), AUTOSAVE_MS);
    },
    [doSave],
  );

  const onReady = useCallback((h: CanvasHandle) => {
    handleRef.current = h;
    setHandle(h);
  }, []);

  async function reloadFromDisk() {
    const b = await load();
    if (!b || !handleRef.current) return;
    conflict.current = false;
    lastVersion.current = null;
    handleRef.current.replace(b.scene);
    setBoard(b);
    setSave({ kind: 'idle' });
  }

  const status =
    save.kind === 'pending'
      ? 'Unsaved changes'
      : save.kind === 'saving'
        ? 'Saving…'
        : save.kind === 'saved'
          ? 'Saved to vault'
          : save.kind === 'error'
            ? save.message
            : save.kind === 'conflict'
              ? null
              : board
                ? 'Saved to vault'
                : '';

  return (
    <div className="wz-page flex flex-col gap-2" data-board-editor="">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="c-btn inline-flex items-center gap-1.5" onClick={onBack}>
          <ArrowLeft size={14} strokeWidth={1.75} aria-hidden />
          Boards
        </button>
        <h1 className="text-[15px] font-medium text-os-text">{name}</h1>
        {board && <span className="text-[11.5px] text-os-dim">{board.path}</span>}
        <span className="ml-auto text-[12px] text-os-dim" data-save-state={save.kind} role="status">
          {status}
        </span>
      </div>
      {save.kind === 'conflict' && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg-t border border-os-border bg-os-surface px-3 py-2 text-[12.5px] text-os-text" role="alert">
          <span>{save.message} Autosave is paused so nothing on disk is lost.</span>
          <button type="button" className="c-btn" onClick={() => void reloadFromDisk()}>
            Reload from disk
          </button>
          <button type="button" className="c-btn" onClick={() => void doSave(true)}>
            Overwrite with my version
          </button>
        </div>
      )}
      {board?.warnings.length ? <p className="text-[12px] text-os-dim">{board.warnings.join(' ')}</p> : null}
      {loadError && <p className="text-[12.5px] text-os-dim" role="alert">{loadError}</p>}
      {board && (
        <div className="flex min-h-0 flex-1 gap-3">
          <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden rounded-md-t border border-os-border" data-board-canvas="">
            <ExcalidrawCanvas scene={board.scene} onReady={onReady} onChange={onChange} theme={theme} />
          </div>
          <BoardAgentPanel boardName={name} handle={handle} rulesSource={rulesSource} />
        </div>
      )}
    </div>
  );
}
