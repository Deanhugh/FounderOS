import { PageHeader } from '@/components/PageHeader';
import { SoftwareFactoryMap } from '@/components/software-factory/Map';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default function SoftwareFactoryMapPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Factories · software lifecycle"
        title="Software Factory map"
        back={{ href: '/software-factory', label: 'Software Factory' }}
      />
      <SoftwareFactoryMap />
    </div>
  );
}
