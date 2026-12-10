'use client';

import { useEffect, useState } from 'react';
import { SetupLink } from '@/components/SetupLink';

export type VaultWriteState = {
  enabled: boolean;
  state: string;
  detail: string;
  writeDir?: string;
};

type SaveOk = { ok: true; path: string };
type SaveFail = { ok: false; status: number; error: string; suggested?: string; suggestedFilename?: string; path?: string };

let cached: Promise<VaultWriteState> | null = null;

export function loadVaultWriteState(): Promise<VaultWriteState> {
  if (!cached) {
    cached = fetch('/api/brain/notes')
      .then((res) => res.json())
      .then((body: VaultWriteState) => body)
      .catch(() => ({ enabled: false, state: 'error', detail: 'Could not read write-back status.' }));
  }
  return cached;
}

export function useVaultWrite(): VaultWriteState | null {
  const [status, setStatus] = useState<VaultWriteState | null>(null);
  useEffect(() => {
    let live = true;
    void loadVaultWriteState().then((next) => {
      if (live) setStatus(next);
    });
    return () => {
      live = false;
    };
  }, []);
  return status;
}

export async function saveToSecondBrain(input: {
  title?: string;
  filename?: string;
  content: string;
  subdir?: string;
  overwrite?: boolean;
}): Promise<SaveOk | SaveFail> {
  const res = await fetch('/api/brain/notes', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    path?: string;
    error?: string;
    suggested?: string;
    suggestedFilename?: string;
  };
  if (res.ok && body.ok && typeof body.path === 'string') return { ok: true, path: body.path };
  return {
    ok: false,
    status: res.status,
    error: typeof body.error === 'string' ? body.error : 'The note could not be saved.',
    suggested: body.suggested,
    suggestedFilename: body.suggestedFilename,
    path: body.path,
  };
}

/** One line when write-back is off. Hidden while the status is still loading, and hidden when it is on. */
export function VaultWriteNotice() {
  const status = useVaultWrite();
  if (!status || status.enabled) return null;
  return (
    <p className="mb-2 flex flex-wrap items-center gap-2 px-1 text-[11.5px] text-os-dim">
      <span>{status.detail}</span>
      <SetupLink href="/integrations#obsidian" hint="OBSIDIAN_VAULT and OBSIDIAN_WRITE_DIR" />
    </p>
  );
}

export function SaveToSecondBrain({ title, content }: { title: string; content: string }) {
  const status = useVaultWrite();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState<SaveFail | null>(null);

  if (!status?.enabled) return null;

  async function save(extra: { filename?: string; overwrite?: boolean }) {
    setBusy(true);
    setMessage(null);
    const result = await saveToSecondBrain({ title, content, ...extra });
    setBusy(false);
    if (result.ok) {
      setConflict(null);
      setMessage(`Saved ${result.path}`);
      return;
    }
    if (result.status === 409 && result.suggestedFilename) {
      setConflict(result);
      setMessage(result.error);
      return;
    }
    setConflict(null);
    setMessage(result.error);
  }

  return (
    <div className="mt-1">
      <button type="button" className="text-[11px] text-os-dim hover:text-os-text disabled:opacity-50" disabled={busy} onClick={() => void save({})}>
        {busy ? 'Saving…' : 'Save to Second Brain'}
      </button>
      {message && <p className="mt-1 text-[11px] text-os-dim">{message}</p>}
      {conflict?.suggestedFilename && (
        <span className="mt-1 flex flex-wrap gap-2">
          <button type="button" className="text-[11px] text-os-accent" disabled={busy} onClick={() => void save({ filename: conflict.suggestedFilename })}>
            Save as {conflict.suggestedFilename}
          </button>
          <button type="button" className="text-[11px] text-os-dim hover:text-os-text" disabled={busy} onClick={() => void save({ overwrite: true })}>
            Overwrite existing
          </button>
        </span>
      )}
    </div>
  );
}
