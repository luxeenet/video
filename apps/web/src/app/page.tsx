import Link from 'next/link';
import { Play, ArrowRight } from 'lucide-react';
import { formatDuration, formatTzs, type PublicBrandSettings, type VideoSummaryDTO } from '@ppv/shared';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { VideoCard } from '@/components/VideoCard';
import { apiFetch, BRAND_NAME, BRAND_TAGLINE } from '@/lib/api';

export const dynamic = 'force-dynamic';

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  videoCount: number;
}

export default async function HomePage() {
  const [settings, featuredRes, recentRes, popularRes, recommendedRes, categoriesRes] = await Promise.all([
    apiFetch<PublicBrandSettings>('/api/v1/settings/public', { isServer: true }).catch(() => ({
      brandName: BRAND_NAME,
      brandTagline: BRAND_TAGLINE,
      supportEmail: '',
      currency: 'TZS' as const,
    })),
    apiFetch<{ data: VideoSummaryDTO[] }>('/api/v1/videos?sort=featured&limit=1', { isServer: true }).catch(() => ({
      data: [],
    })),
    apiFetch<{ data: VideoSummaryDTO[] }>('/api/v1/videos?sort=recent&limit=8', { isServer: true }).catch(() => ({
      data: [],
    })),
    apiFetch<{ data: VideoSummaryDTO[] }>('/api/v1/videos?sort=popular&limit=4', { isServer: true }).catch(() => ({
      data: [],
    })),
    apiFetch<{ data: VideoSummaryDTO[] }>('/api/v1/videos?sort=recommended&limit=4', { isServer: true }).catch(() => ({
      data: [],
    })),
    apiFetch<{ data: CategoryItem[] }>('/api/v1/categories', { isServer: true }).catch(() => ({
      data: [],
    })),
  ]);

  const featured = featuredRes.data[0] || recentRes.data[0] || null;

  return (
    <>
      <Navbar brandName={settings.brandName} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 space-y-12">
        {/* Featured Hero */}
        {featured ? (
          <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="relative aspect-video lg:col-span-7 bg-gray-100">
                {featured.staticThumbnailUrl ? (
                  <img
                    src={featured.staticThumbnailUrl}
                    alt={featured.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-gray-400">
                    <Play className="h-12 w-12" />
                  </div>
                )}
              </div>
              <div className="flex flex-col justify-between p-6 lg:col-span-5 lg:p-8">
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-blue-600">
                    <span className="rounded bg-blue-50 px-2 py-0.5">Featured</span>
                    {featured.category && <span className="text-gray-500">{featured.category.name}</span>}
                    <span className="text-gray-400">• {formatDuration(featured.durationSeconds)}</span>
                  </div>
                  <h1 className="mt-3 text-2xl font-bold tracking-tight text-gray-900">{featured.title}</h1>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-gray-600">{featured.description}</p>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href={`/watch/${featured.slug}`}
                    className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {featured.accessType === 'FREE'
                      ? 'Watch Free'
                      : `Watch Now • ${formatTzs(featured.priceTzs)}`}
                  </Link>
                  <Link
                    href="/browse"
                    className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Explore Catalog
                  </Link>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="rounded-xl border border-gray-200 bg-white p-8 text-center">
            <h1 className="text-xl font-bold text-gray-900">{settings.brandName}</h1>
            <p className="mt-2 text-sm text-gray-600">{settings.brandTagline}</p>
            <p className="mt-4 text-xs text-gray-400">No published videos yet. Sign in to the Admin Panel to upload content.</p>
          </section>
        )}

        {/* Categories */}
        {categoriesRes.data.length > 0 && (
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Categories</h2>
              <Link href="/categories" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700">
                All categories <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {categoriesRes.data.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/category/${cat.slug}`}
                  className="rounded-lg border border-gray-200 bg-white p-4 hover:border-blue-300 transition-colors"
                >
                  <p className="text-sm font-semibold text-gray-900">{cat.name}</p>
                  <p className="mt-1 text-xs text-gray-500">{cat.videoCount} videos</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Recently Uploaded */}
        {recentRes.data.length > 0 && (
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Recently Uploaded</h2>
              <Link href="/browse" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700">
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {recentRes.data.map((video) => (
                <VideoCard key={video.id} video={video} />
              ))}
            </div>
          </section>
        )}

        {/* Popular Videos */}
        {popularRes.data.length > 0 && (
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Popular Now</h2>
              <Link href="/browse?sort=popular" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700">
                More popular <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {popularRes.data.map((video) => (
                <VideoCard key={video.id} video={video} />
              ))}
            </div>
          </section>
        )}

        {/* Recommended */}
        {recommendedRes.data.length > 0 && (
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Recommended for You</h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {recommendedRes.data.map((video) => (
                <VideoCard key={video.id} video={video} />
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer brandName={settings.brandName} brandTagline={settings.brandTagline} />
    </>
  );
}

