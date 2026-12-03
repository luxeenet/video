import Link from 'next/link';
import type { Metadata } from 'next';
import type { PaginatedResponse, VideoSummaryDTO } from '@ppv/shared';
import { CategoryTabs, type CategoryTabItem } from '@/components/CategoryTabs';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { VideoCard } from '@/components/VideoCard';
import { apiFetch } from '@/lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Browse Videos' };

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; sort?: string; accessType?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page || '1'));
  const sort = sp.sort || 'recent';
  const accessType = sp.accessType || '';

  const qs = new URLSearchParams({ page: String(page), limit: '20', sort });
  if (accessType) qs.set('accessType', accessType);

  const [categoriesRes, res] = await Promise.all([
    apiFetch<{ data: CategoryTabItem[] }>('/api/v1/categories', { isServer: true }).catch(() => ({ data: [] })),
    apiFetch<PaginatedResponse<VideoSummaryDTO>>(`/api/v1/videos?${qs.toString()}`, {
      isServer: true,
    }).catch(() => ({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
    })),
  ]);

  return (
    <>
      <Navbar />
      <CategoryTabs categories={categoriesRes.data} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2 text-xs font-medium">
            <Link
              href="/browse?sort=recent"
              className={`rounded-full px-3.5 py-1.5 transition-colors ${
                sort === 'recent' && !accessType
                  ? 'bg-blue-600 text-white'
                  : 'border border-white/10 bg-[#181c24] text-zinc-300 hover:bg-[#222733]'
              }`}
            >
              Latest
            </Link>
            <Link
              href="/browse?sort=popular"
              className={`rounded-full px-3.5 py-1.5 transition-colors ${
                sort === 'popular'
                  ? 'bg-blue-600 text-white'
                  : 'border border-white/10 bg-[#181c24] text-zinc-300 hover:bg-[#222733]'
              }`}
            >
              Popular
            </Link>
            <Link
              href="/browse?accessType=FREE"
              className={`rounded-full px-3.5 py-1.5 transition-colors ${
                accessType === 'FREE'
                  ? 'bg-blue-600 text-white'
                  : 'border border-white/10 bg-[#181c24] text-zinc-300 hover:bg-[#222733]'
              }`}
            >
              Free
            </Link>
            <Link
              href="/browse?accessType=PAID"
              className={`rounded-full px-3.5 py-1.5 transition-colors ${
                accessType === 'PAID'
                  ? 'bg-blue-600 text-white'
                  : 'border border-white/10 bg-[#181c24] text-zinc-300 hover:bg-[#222733]'
              }`}
            >
              Paid
            </Link>
          </div>
          <span className="text-xs text-zinc-500">{res.pagination.total} videos</span>
        </div>

        {res.data.length === 0 ? (
          <div className="mt-10 rounded-xl border border-white/[0.08] bg-[#12151b] p-10 text-center text-sm text-zinc-400">
            No videos found matching this filter.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {res.data.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        )}

        {res.pagination.totalPages > 1 && (
          <div className="mt-8 flex items-center justify-center gap-3 text-xs font-medium">
            {page > 1 && (
              <Link
                href={`/browse?page=${page - 1}&sort=${sort}${accessType ? `&accessType=${accessType}` : ''}`}
                className="rounded-full border border-white/10 bg-[#181c24] px-4 py-1.5 text-zinc-200 hover:bg-[#222733]"
              >
                Previous
              </Link>
            )}
            <span className="text-zinc-500">
              Page {res.pagination.page} of {res.pagination.totalPages}
            </span>
            {page < res.pagination.totalPages && (
              <Link
                href={`/browse?page=${page + 1}&sort=${sort}${accessType ? `&accessType=${accessType}` : ''}`}
                className="rounded-full border border-white/10 bg-[#181c24] px-4 py-1.5 text-zinc-200 hover:bg-[#222733]"
              >
                Next
              </Link>
            )}
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
