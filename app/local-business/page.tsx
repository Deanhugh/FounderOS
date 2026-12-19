import { PageHeader } from '@/components/PageHeader';
import { LocalBusinessBoard } from '@/components/gtm/LocalBusinessBoard';
import { loadLocalBusinessBoard } from '@/lib/gtm/load';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default function LocalBusinessPage({ searchParams }: { searchParams?: { run?: string } }) {
  const data = loadLocalBusinessBoard(searchParams?.run?.trim() || null);
  return (
    <div>
      <PageHeader eyebrow="Growth · vault-backed GTM" title="Local Business Data" />
      <LocalBusinessBoard initial={data} />
    </div>
  );
}
