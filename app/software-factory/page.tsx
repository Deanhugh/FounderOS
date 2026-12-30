import { PageHeader } from '@/components/PageHeader';
import { SoftwareFactoryBoard } from '@/components/software-factory/Board';
import { loadSoftwareFactoryBoard } from '@/lib/software-factory/load';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function SoftwareFactoryPage({
  searchParams,
}: {
  searchParams?: { project?: string; sample?: string };
}) {
  const data = await loadSoftwareFactoryBoard({
    project: searchParams?.project?.trim() || null,
    sample: searchParams?.sample === '1',
  });
  return (
    <div>
      <PageHeader
        eyebrow="Factories · software lifecycle"
        title="Software Factory"
        right={
          <a href="/software-factory/map" className="text-[13px] text-os-accent hover:underline">
            Process map
          </a>
        }
      />
      <SoftwareFactoryBoard initial={data} />
    </div>
  );
}
