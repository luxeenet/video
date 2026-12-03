import Link from 'next/link';

export interface CategoryTabItem {
  id: string;
  name: string;
  slug: string;
  videoCount?: number;
}

export function CategoryTabs({
  categories,
  activeSlug = '',
}: {
  categories: CategoryTabItem[];
  activeSlug?: string;
}) {
  return (
    <div className="border-b border-white/[0.08] bg-[#0b0d10]">
      <div className="mx-auto flex max-w-7xl items-center gap-6 overflow-x-auto no-scrollbar px-4 sm:px-6">
        <Link
          href="/"
          className={`relative shrink-0 py-3 text-sm font-medium transition-colors ${
            !activeSlug ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          All
          {!activeSlug && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-white" />
          )}
        </Link>

        {categories.map((cat) => {
          const isActive = activeSlug === cat.slug;
          return (
            <Link
              key={cat.id}
              href={`/category/${cat.slug}`}
              className={`relative shrink-0 py-3 text-sm font-medium transition-colors ${
                isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {cat.name}
              {isActive && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-white" />
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

