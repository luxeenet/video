import Link from 'next/link';
import type { Metadata } from 'next';
import type { PaginatedResponse, VideoSummaryDTO } from '@ppv/shared';
import { CategoryTabs, type CategoryTabItem } from '@/components/CategoryTabs';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { VideoCard } from '@/components/VideoCard';
import { apiFetch } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Category: ${slug}` };
}

export default async function CategoryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page || '1'));

  const [categoriesRes, res] = await Promise.all([
    apiFetch<{ data: CategoryTabItem[] }>('/api/v1/categories', { isServer: true }).catch(() => ({ data: [] })),
    apiFetch<PaginatedResponse<VideoSummaryDTO>>(
      `/api/v1/videos?category=${encodeURIComponent(slug)}&page=${page}&limit=20`,
      { isServer: true }
    ).catch(() => ({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
    })),
  ]);

  return (
    <>
      <Navbar />
      <CategoryTabs categories={categoriesRes.data} activeSlug={slug} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-6">
        {res.data.length === 0 ? (
          <div className="mt-10 rounded-xl border border-white/[0.08] bg-[#12151b] p-10 text-center text-sm text-zinc-400">
            No published videos in this category yet.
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
                href={`/category/${slug}?page=${page - 1}`}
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
                href={`/category/${slug}?page=${page + 1}`}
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
