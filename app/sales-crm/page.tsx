import { PageHeader } from '@/components/PageHeader';

export const dynamic = 'force-dynamic';

/**
 * Sales CRM — the separate local sales pipeline app, embedded like Research.
 * Only the URL is stored here; the Sales CRM source lives in its own private repo.
 */
const UI_URL = 'http://localhost:4660';

async function isUp(): Promise<boolean> {
  try {
    await fetch(UI_URL, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(1500) });
    return true;
  } catch {
    return false;
  }
}

export default async function SalesCrmPage() {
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
        eyebrow="Sales CRM on this Mac. Orbit Prism sales pipeline tracked in Notion."
        title="Sales CRM"
        right={open}
      />
      {up ? (
        <iframe
          src={UI_URL}
          title="Sales CRM"
          data-g-exempt="separate local sales pipeline app"
          className="w-full flex-1 rounded-md border-0"
          style={{ minHeight: 'calc(100vh - 180px)' }}
        />
      ) : (
        <div data-sales-crm-down="" className="rounded-md border border-os-border p-6 text-[13px] text-os-muted">
          <p className="text-os-text">Sales CRM is not running.</p>
          <p className="mt-2">
            Start it in the Sales CRM folder with <code>npm start</code> (port 4660). Then reload this page.
          </p>
        </div>
      )}
    </div>
  );
}
