import Link from 'next/link';
import type { Metadata } from 'next';
import type { PaginatedResponse, VideoSummaryDTO } from '@ppv/shared';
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

  const res = await apiFetch<PaginatedResponse<VideoSummaryDTO>>(
    `/api/v1/videos?category=${encodeURIComponent(slug)}&page=${page}&limit=12`,
    { isServer: true }
  ).catch(() => ({
    data: [],
    pagination: { page: 1, limit: 12, total: 0, totalPages: 1 },
  }));

  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="border-b border-gray-200 pb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-blue-600 uppercase tracking-wide">Category</p>
            <h1 className="mt-1 text-xl font-bold text-gray-900 capitalize">{slug.replace(/-/g, ' ')}</h1>
          </div>
          <Link href="/categories" className="text-xs font-medium text-gray-600 hover:text-gray-900">
            All Categories
          </Link>
        </div>

        {res.data.length === 0 ? (
          <div className="mt-10 rounded-lg border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
            No published videos in this category yet.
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

