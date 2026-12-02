import type { Metadata } from 'next';
import type { PaginatedResponse, VideoSummaryDTO } from '@ppv/shared';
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

  const res = await apiFetch<PaginatedResponse<VideoSummaryDTO>>(
    `/api/v1/videos/search?q=${encodeURIComponent(q)}&page=${page}&limit=12`,
    { isServer: true }
  ).catch(() => ({
    data: [],
    pagination: { page: 1, limit: 12, total: 0, totalPages: 1 },
  }));

  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-xl font-bold text-gray-900">
          {q ? `Search results for "${q}"` : 'Search Videos'}
        </h1>
        <p className="mt-1 text-xs text-gray-500">{res.pagination.total} matching videos</p>

        {res.data.length === 0 ? (
          <div className="mt-10 rounded-lg border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
            No matching videos found. Try another keyword.
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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

