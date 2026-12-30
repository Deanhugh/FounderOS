import Link from 'next/link';

const LINKS = [
  { href: '/content-factory', label: 'Board' },
  { href: '/content-factory/review', label: 'Review desk' },
  { href: '/content-factory/map', label: 'Process map' },
] as const;

export function ContentFactorySubnav({ current }: { current: (typeof LINKS)[number]['href'] }) {
  return (
    <nav aria-label="Content Factory" className="mb-4 flex flex-wrap gap-2">
      {LINKS.map((link) => {
        const active = link.href === current;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`rounded-full border px-3 py-1 text-[12.5px] ${
              active
                ? 'border-os-accent bg-os-surface2 text-os-text'
                : 'border-os-border bg-os-surface text-os-muted hover:text-os-text'
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
