import { PageHeader } from '@/components/PageHeader';

export const dynamic = 'force-dynamic';

/**
 * DealFlow — the separate local acquisition pipeline app, embedded like Research.
 * Only the URL is stored here; the DealFlow source lives in its own private repo.
 */
const UI_URL = 'http://localhost:4650';

async function isUp(): Promise<boolean> {
  try {
    await fetch(UI_URL, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(1500) });
    return true;
  } catch {
    return false;
  }
}

export default async function DealFlowPage() {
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
        eyebrow="DealFlow on this Mac. Business acquisitions tracked in Notion."
        title="DealFlow"
        right={open}
      />
      {up ? (
        <iframe
          src={UI_URL}
          title="DealFlow"
          data-g-exempt="separate local acquisition pipeline app"
          className="w-full flex-1 rounded-md border-0"
          style={{ minHeight: 'calc(100vh - 180px)' }}
        />
      ) : (
        <div data-dealflow-down="" className="rounded-md border border-os-border p-6 text-[13px] text-os-muted">
          <p className="text-os-text">DealFlow is not running.</p>
          <p className="mt-2">
            Start it in the DealFlow folder with <code>npm start</code> (port 4650). Then reload this page.
          </p>
        </div>
      )}
    </div>
  );
}
