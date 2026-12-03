import type { Metadata } from 'next';
import type { PaginatedResponse, VideoSummaryDTO } from '@ppv/shared';
import { CategoryTabs, type CategoryTabItem } from '@/components/CategoryTabs';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { VideoCard } from '@/components/VideoCard';
import { apiFetch } from '@/lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Search Videos' };

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q || '').trim();
  const page = Math.max(1, Number(sp.page || '1'));

  const [categoriesRes, res] = await Promise.all([
    apiFetch<{ data: CategoryTabItem[] }>('/api/v1/categories', { isServer: true }).catch(() => ({ data: [] })),
    apiFetch<PaginatedResponse<VideoSummaryDTO>>(
      `/api/v1/videos/search?q=${encodeURIComponent(q)}&page=${page}&limit=20`,
      { isServer: true }
    ).catch(() => ({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
    })),
  ]);

  return (
    <>
      <Navbar initialQuery={q} />
      <CategoryTabs categories={categoriesRes.data} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-6">
        {q && (
          <p className="mb-4 text-xs text-zinc-400">
            {res.pagination.total} results for <span className="font-medium text-white">&ldquo;{q}&rdquo;</span>
          </p>
        )}

        {res.data.length === 0 ? (
          <div className="mt-10 rounded-xl border border-white/[0.08] bg-[#12151b] p-10 text-center text-sm text-zinc-400">
            No matching videos found. Try another keyword.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {res.data.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
