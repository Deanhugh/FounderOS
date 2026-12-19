import { PageHeader } from '@/components/PageHeader';
import { ViralMonitorBoard } from '@/components/gtm/ViralMonitorBoard';
import { loadViralMonitorBoard } from '@/lib/gtm/load';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default function ViralMonitorPage({ searchParams }: { searchParams?: { run?: string } }) {
  const data = loadViralMonitorBoard(searchParams?.run?.trim() || null);
  return (
    <div>
      <PageHeader eyebrow="Growth · vault-backed GTM" title="Viral Post Monitor" />
      <ViralMonitorBoard initial={data} />
    </div>
  );
}
