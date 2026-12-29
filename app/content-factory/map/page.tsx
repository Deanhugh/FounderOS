import { PageHeader } from '@/components/PageHeader';
import { ProcessMap } from '@/components/content-factory/ProcessMap';
import { ContentFactorySubnav } from '@/components/content-factory/Subnav';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default function ContentFactoryMapPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Content · process map"
        title="Process map"
        back={{ href: '/content-factory', label: 'Content Factory' }}
      />
      <ContentFactorySubnav current="/content-factory/map" />
      <ProcessMap />
    </div>
  );
}
