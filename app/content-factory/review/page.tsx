import { PageHeader } from '@/components/PageHeader';
import { ReviewDesk } from '@/components/content-factory/ReviewDesk';
import { ContentFactorySubnav } from '@/components/content-factory/Subnav';
import { loadContentFactoryBoard } from '@/lib/content-factory/load';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function ContentFactoryReviewPage() {
  const data = await loadContentFactoryBoard();
  return (
    <div>
      <PageHeader
        eyebrow="Content · Howard approval"
        title="Review desk"
        back={{ href: '/content-factory', label: 'Content Factory' }}
      />
      <ContentFactorySubnav current="/content-factory/review" />
      <ReviewDesk initial={data} />
    </div>
  );
}
