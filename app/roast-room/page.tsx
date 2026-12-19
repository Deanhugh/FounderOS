import { PageHeader } from '@/components/PageHeader';
import { GPage, GSectionHeader } from '@/components/g';
import { RoastRoom } from '@/components/roast-room/Room';
import { getAppearance } from '@/lib/appearance-server';
import { treeFor } from '@/lib/appearance';
import { loadRoastPage } from '@/lib/roast-room/page-data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Roast Room, ported in. Twelve advisors, a debate, a scored verdict.
 * The brains and the council shape come from the MIT Roast Room project.
 */
export default function RoastRoomPage({ searchParams }: { searchParams?: { session?: string } }) {
  const data = loadRoastPage(searchParams?.session?.trim() || null);
  const room = <RoastRoom initial={data} />;
  if (treeFor(getAppearance(), '/roast-room') === 'glados') {
    return (
      <GPage>
        <GSectionHeader
          size="page"
          title="RoastRoom"
          caption="Twelve advisors built from public work. They argue, then the Chair scores the decision."
        />
        {room}
      </GPage>
    );
  }
  return (
    <div>
      <PageHeader
        eyebrow="Knowledge"
        title="RoastRoom"
      />
      {room}
    </div>
  );
}
