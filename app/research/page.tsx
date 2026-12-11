import { PageHeader } from '@/components/PageHeader';

export const dynamic = 'force-dynamic';

/**
 * Research — Open Notebook (github.com/lfnovo/open-notebook, MIT), embedded.
 * It runs locally in Docker (services/open-notebook) on 127.0.0.1 only and
 * uses the host's Ollama models, so nothing here leaves the machine. Notes
 * sync as Markdown into the vault's research/ folder (services/open-notebook/
 * sync-notes.mjs). Honest or absent: if the stack is down the page says so
 * instead of showing a blank frame.
 */
const UI_URL = process.env.OPEN_NOTEBOOK_UI_URL || 'http://localhost:8502';
const API_URL = process.env.OPEN_NOTEBOOK_API_URL || 'http://127.0.0.1:5055';

async function isUp(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/health`, { cache: 'no-store', signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

export default async function ResearchPage() {
  const up = await isUp();
  const open = (
    <a
      href={UI_URL}
      target="_blank"
      rel="noreferrer"
      className="text-[13px] text-os-muted transition-colors hover:text-os-text"
    >
      Open in a new tab ↗
    </a>
  );
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        eyebrow="Open Notebook on this Mac, with local Ollama models. Notes sync to the vault's research folder."
        title="Research"
        right={up ? open : undefined}
      />
      {up ? (
        <iframe
          src={UI_URL}
          title="Open Notebook"
          data-g-exempt="third-party local research app"
          className="w-full flex-1 rounded-md border-0"
          style={{ minHeight: 'calc(100vh - 180px)' }}
          allow="clipboard-read; clipboard-write; fullscreen"
        />
      ) : (
        <div data-research-down="" className="rounded-md border border-os-border p-6 text-[13px] text-os-muted">
          <p className="text-os-text">Open Notebook is not running.</p>
          <p className="mt-2">
            Say “launch the OS”, or start Docker Desktop and run <code>docker compose up -d</code> in{' '}
            <code>services/open-notebook</code>. Then reload this page.
          </p>
        </div>
      )}
    </div>
  );
}
