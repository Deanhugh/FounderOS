import { PageHeader } from '@/components/PageHeader';
import { BuyerSignalBoard } from '@/components/gtm/BuyerSignalBoard';
import { loadBuyerSignalBoard } from '@/lib/gtm/load';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default function BuyerSignalPage({ searchParams }: { searchParams?: { run?: string } }) {
  const data = loadBuyerSignalBoard(searchParams?.run?.trim() || null);
  return (
    <div>
      <PageHeader eyebrow="Growth · vault-backed GTM" title="Buyer Signal" />
      <BuyerSignalBoard initial={data} />
    </div>
  );
}
