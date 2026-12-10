'use client';

import { useState } from 'react';
import { SetupLink } from '@/components/SetupLink';
import { saveToSecondBrain, useVaultWrite } from '@/components/vault/SaveToSecondBrain';
import type { BoardAction } from '@/lib/boards/agent';
import type { CanvasHandle } from '@/components/boards/ExcalidrawCanvas';

type Msg = { id: number; role: 'user' | 'agent'; text: string; markdown?: string; note?: string; error?: boolean };

const QUICK: { action: BoardAction; label: string; needsTopic?: boolean }[] = [
  { action: 'plan', label: 'Plan a video', needsTopic: true },
  { action: 'tidy', label: 'Tidy layout' },
  { action: 'summarize', label: 'Summarize board' },
  { action: 'script', label: 'Turn into script outline' },
];

let seq = 0;

/** The AI agent beside the board: chat plus quick actions. Board changes come back as operations the canvas checks and applies in one undoable step. */
export function BoardAgentPanel({ boardName, handle, rulesSource }: { boardName: string; handle: CanvasHandle | null; rulesSource: 'vault' | 'default' }) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);

  async function run(action: BoardAction) {
    if (!handle || busy) return;
    const prompt = input.trim();
    if (action === 'plan' && !prompt) {
      setMessages((m) => [...m, { id: ++seq, role: 'agent', text: 'Type the video topic in the box first, then press Plan a video.', error: true }]);
      return;
    }
    if (action === 'chat' && !prompt) return;
    const label = QUICK.find((q) => q.action === action)?.label;
    setMessages((m) => [...m, { id: ++seq, role: 'user', text: label ? label + (prompt && action === 'plan' ? ': ' + prompt : '') : prompt }]);
    setBusy(true);
    try {
      const res = await fetch('/api/boards/agent', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, prompt, board: boardName, summary: handle.summary() }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; reply?: string; ops?: unknown[]; markdown?: string; error?: string };
      if (!res.ok || !body.ok) {
        setMessages((m) => [...m, { id: ++seq, role: 'agent', text: body.error ?? 'The agent could not answer.', error: true }]);
        return;
      }
      let note: string | undefined;
      if (body.ops && body.ops.length) {
        const result = handle.apply(body.ops);
        note = result.applied
          ? 'Applied ' + result.applied + ' change' + (result.applied === 1 ? '' : 's') + ' as one step (Ctrl+Z or Cmd+Z undoes it).'
          : 'No changes were applied.';
        if (result.rejected.length) note += ' Skipped ' + result.rejected.length + ': ' + result.rejected.slice(0, 3).map((r) => r.reason).join(' ');
      }
      setMessages((m) => [...m, { id: ++seq, role: 'agent', text: body.reply || (body.markdown ? 'Done.' : 'No reply.'), markdown: body.markdown, note }]);
      if (action !== 'tidy' && action !== 'summarize' && action !== 'script') setInput('');
    } catch {
      setMessages((m) => [...m, { id: ++seq, role: 'agent', text: 'The agent could not be reached.', error: true }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="flex w-[340px] shrink-0 flex-col gap-2 rounded-lg-t border border-os-border bg-os-surface p-3" data-board-agent="">
      <div>
        <h2 className="text-[13px] font-medium text-os-text">Board agent</h2>
        <p className="text-[11.5px] text-os-dim">
          {rulesSource === 'vault' ? 'Following _board-rules.md from your vault.' : 'Following the built-in board rules (add _board-rules.md to the boards folder to change them).'}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {QUICK.map((q) => (
          <button key={q.action} type="button" className="c-btn" disabled={!handle || busy} onClick={() => void run(q.action)} data-quick={q.action}>
            {q.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto" aria-live="polite">
        {messages.length === 0 && (
          <p className="text-[12px] text-os-dim">
            Ask for changes, for example: add a sticky note under #2 with three setup steps, or rename the first column to #1 Why Obsidian. To plan a video, type the topic and press Plan a video.
          </p>
        )}
        {messages.map((m) => (
          <AgentMessage key={m.id} msg={m} boardName={boardName} />
        ))}
        {busy && <p className="text-[12px] text-os-dim">Thinking…</p>}
      </div>
      <form
        className="flex flex-col gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void run('chat');
        }}
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={3}
          placeholder="Ask the agent, or type a video topic"
          disabled={!handle || busy}
          className="rounded-md-t border border-os-border bg-transparent px-2.5 py-2 text-[13px] text-os-text outline-none disabled:opacity-50"
          data-agent-input=""
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void run('chat');
            }
          }}
        />
        <button type="submit" className="c-btn self-end" disabled={!handle || busy || !input.trim()}>
          Send
        </button>
      </form>
    </aside>
  );
}

function AgentMessage({ msg, boardName }: { msg: Msg; boardName: string }) {
  return (
    <div className={msg.role === 'user' ? 'ml-6 rounded-md-t border border-os-border px-2.5 py-1.5' : 'px-0.5'} data-role={msg.role}>
      <p className={'whitespace-pre-wrap text-[12.5px] ' + (msg.error ? 'text-os-dim' : 'text-os-text')}>{msg.text}</p>
      {msg.note && <p className="mt-1 text-[11.5px] text-os-dim">{msg.note}</p>}
      {msg.markdown && (
        <>
          <pre className="mt-1.5 max-h-64 overflow-auto whitespace-pre-wrap rounded-md-t border border-os-border p-2 text-[12px] text-os-text">{msg.markdown}</pre>
          <SaveMarkdown markdown={msg.markdown} title={boardName + (msg.markdown.includes('script outline') ? ' script outline' : ' summary')} />
        </>
      )}
    </div>
  );
}

function SaveMarkdown({ markdown, title }: { markdown: string; title: string }) {
  const status = useVaultWrite();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<string | null>(null);
  const enabled = status?.enabled === true;

  async function save(filename?: string) {
    setBusy(true);
    const result = await saveToSecondBrain({ title: filename ? undefined : title, filename, content: markdown });
    setBusy(false);
    if (result.ok) {
      setSuggested(null);
      setMessage('Saved ' + result.path);
    } else {
      setSuggested(result.status === 409 ? (result.suggestedFilename ?? null) : null);
      setMessage(result.error);
    }
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] text-os-dim">
      <button type="button" className="c-btn" disabled={!enabled || busy} onClick={() => void save()}>
        {busy ? 'Saving…' : 'Save to Second Brain'}
      </button>
      {suggested && (
        <button type="button" className="c-btn" disabled={busy} onClick={() => void save(suggested)}>
          Save as {suggested}
        </button>
      )}
      {status && !enabled && (
        <>
          <span>{status.detail}</span>
          <SetupLink href="/integrations#obsidian" hint="OBSIDIAN_VAULT and OBSIDIAN_WRITE_DIR" />
        </>
      )}
      {message && <span>{message}</span>}
    </div>
  );
}
