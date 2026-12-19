import { PageHeader } from '@/components/PageHeader';
import { IcpGateBoard } from '@/components/gtm/IcpGateBoard';
import { loadIcpGateBoard } from '@/lib/gtm/load';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default function IcpGatePage({ searchParams }: { searchParams?: { run?: string } }) {
  const data = loadIcpGateBoard(searchParams?.run?.trim() || null);
  return (
    <div>
      <PageHeader eyebrow="Growth · vault-backed GTM" title="Pre-enrichment ICP Gate" />
      <IcpGateBoard initial={data} />
    </div>
  );
}
