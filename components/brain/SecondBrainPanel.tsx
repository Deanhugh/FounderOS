'use client';

import { useState } from 'react';
import { SetupLink } from '@/components/SetupLink';
import { saveToSecondBrain, useVaultWrite } from '@/components/vault/SaveToSecondBrain';

/** Save a note into the vault write folder. Disabled, with the reason, when write-back is off. */
export function SecondBrainPanel() {
  const status = useVaultWrite();
  const [title, setTitle] = useState('');
  const [subdir, setSubdir] = useState('');
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [suggestedFilename, setSuggestedFilename] = useState<string | null>(null);

  const enabled = status?.enabled === true;

  async function save(extra: { filename?: string; overwrite?: boolean }) {
    if (!enabled) return;
    setBusy(true);
    setMessage(null);
    const result = await saveToSecondBrain({
      title: extra.filename ? undefined : title,
      filename: extra.filename,
      content,
      subdir: subdir.trim() || undefined,
      overwrite: extra.overwrite,
    });
    setBusy(false);
    if (result.ok) {
      setSuggestedFilename(null);
      setMessage(`Saved ${result.path}`);
      setContent('');
      return;
    }
    setSuggestedFilename(result.status === 409 ? result.suggestedFilename ?? null : null);
    setMessage(result.error);
  }

  return (
    <section className="mt-5 rounded-lg-t border border-os-border bg-os-surface p-6" data-second-brain="">
      <h2 className="text-sm font-medium">Second Brain</h2>
      {!status && <p className="mt-2 text-[12.5px] text-os-dim">Checking write-back…</p>}
      {status && !enabled && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[12.5px] text-os-dim">
          <span>{status.detail}</span>
          <SetupLink href="/integrations#obsidian" hint="OBSIDIAN_VAULT and OBSIDIAN_WRITE_DIR" />
        </div>
      )}
      {status && enabled && <p className="mt-2 text-[12.5px] text-os-dim">{status.detail}</p>}
      <form
        className="mt-4 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save({});
        }}
      >
        <label className="flex flex-col gap-1 text-[12px] text-os-dim">
          Title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={!enabled || busy}
            className="rounded-md-t border border-os-border bg-transparent px-3 py-2 text-[13px] text-os-text outline-none disabled:opacity-50"
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-os-dim">
          Folder inside the write directory
          <input
            value={subdir}
            onChange={(e) => setSubdir(e.target.value)}
            disabled={!enabled || busy}
            placeholder="optional"
            className="rounded-md-t border border-os-border bg-transparent px-3 py-2 text-[13px] text-os-text outline-none disabled:opacity-50"
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-os-dim">
          Note
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            disabled={!enabled || busy}
            rows={4}
            className="rounded-md-t border border-os-border bg-transparent px-3 py-2 text-[13px] text-os-text outline-none disabled:opacity-50"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className="c-btn" disabled={!enabled || busy || !title.trim() || !content.trim()}>
            {busy ? 'Saving…' : 'Save to Second Brain'}
          </button>
          {suggestedFilename && (
            <>
              <button type="button" className="c-btn" disabled={busy} onClick={() => void save({ filename: suggestedFilename })}>
                Save as {suggestedFilename}
              </button>
              <button type="button" className="c-btn" disabled={busy} onClick={() => void save({ overwrite: true })}>
                Overwrite existing
              </button>
            </>
          )}
        </div>
        {message && <p className="text-[12.5px] text-os-dim">{message}</p>}
      </form>
    </section>
  );
}
