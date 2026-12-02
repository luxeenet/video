import Link from 'next/link';
import type { Metadata } from 'next';
import type { PaginatedResponse, VideoSummaryDTO } from '@ppv/shared';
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

  const qs = new URLSearchParams({ page: String(page), limit: '12', sort });
  if (accessType) qs.set('accessType', accessType);

  const res = await apiFetch<PaginatedResponse<VideoSummaryDTO>>(`/api/v1/videos?${qs.toString()}`, {
    isServer: true,
  }).catch(() => ({
    data: [],
    pagination: { page: 1, limit: 12, total: 0, totalPages: 1 },
  }));

  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-gray-200 pb-4">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Browse Videos</h1>
            <p className="mt-1 text-xs text-gray-500">{res.pagination.total} published titles available</p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-medium">
            <Link
              href="/browse?sort=recent"
              className={`rounded-md border px-3 py-1.5 ${sort === 'recent' && !accessType ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 bg-white text-gray-700'}`}
            >
              Latest
            </Link>
            <Link
              href="/browse?sort=popular"
              className={`rounded-md border px-3 py-1.5 ${sort === 'popular' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 bg-white text-gray-700'}`}
            >
              Popular
            </Link>
            <Link
              href="/browse?accessType=FREE"
              className={`rounded-md border px-3 py-1.5 ${accessType === 'FREE' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 bg-white text-gray-700'}`}
            >
              Free
            </Link>
            <Link
              href="/browse?accessType=PAID"
              className={`rounded-md border px-3 py-1.5 ${accessType === 'PAID' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 bg-white text-gray-700'}`}
            >
              Paid
            </Link>
          </div>
        </div>

        {res.data.length === 0 ? (
          <div className="mt-12 rounded-lg border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
            No videos found matching this filter.
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
                className="rounded-md border border-gray-200 bg-white px-3 py-1.5 hover:bg-gray-50"
              >
                Previous
              </Link>
            )}
            <span className="text-gray-500">
              Page {res.pagination.page} of {res.pagination.totalPages}
            </span>
            {page < res.pagination.totalPages && (
              <Link
                href={`/browse?page=${page + 1}&sort=${sort}${accessType ? `&accessType=${accessType}` : ''}`}
                className="rounded-md border border-gray-200 bg-white px-3 py-1.5 hover:bg-gray-50"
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

