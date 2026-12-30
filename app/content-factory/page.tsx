import { PageHeader } from '@/components/PageHeader';
import { ContentFactoryBoardView } from '@/components/content-factory/Board';
import { ContentFactorySubnav } from '@/components/content-factory/Subnav';
import { loadContentFactoryBoard } from '@/lib/content-factory/load';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function ContentFactoryPage() {
  const data = await loadContentFactoryBoard();
  return (
    <div>
      <PageHeader eyebrow="Content · Notion calendar" title="Content Factory" />
      <ContentFactorySubnav current="/content-factory" />
      <ContentFactoryBoardView initial={data} />
    </div>
  );
}
