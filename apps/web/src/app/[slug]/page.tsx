import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import type { VideoDetailDTO, VideoSummaryDTO } from '@ppv/shared';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { PlatformStorefront } from '@/components/PlatformStorefront';
import { PlatformWatchShell } from '@/components/PlatformWatchShell';
import { VideoCard } from '@/components/VideoCard';
import { apiFetch, BRAND_NAME } from '@/lib/api';
import { WatchClient } from '../watch/[slug]/WatchClient';

export const dynamic = 'force-dynamic';

interface PlatformResponse {
  data: {
    platform: {
      id: string;
      name: string;
      slug: string;
      description: string | null;
      templateId: string;
    };
    categories: Array<{ id: string; name: string; slug: string; videoCount: number }>;
    videos: VideoSummaryDTO[];
  };
}

async function fetchPlatform(slug: string, category?: string, q?: string): Promise<PlatformResponse['data'] | null> {
  try {
    const qs = new URLSearchParams({ limit: '30' });
    if (category) qs.set('category', category);
    if (q) qs.set('q', q);
    const res = await apiFetch<PlatformResponse>(`/api/v1/platforms/${encodeURIComponent(slug)}?${qs.toString()}`, {
      isServer: true,
    });
    return res.data;
  } catch {
    return null;
  }
}

async function fetchVideo(slug: string, cookieHeader?: string): Promise<VideoDetailDTO | null> {
  try {
    const res = await apiFetch<{ data: VideoDetailDTO }>(`/api/v1/videos/${encodeURIComponent(slug)}`, {
      isServer: true,
      cookieHeader,
    });
    return res.data;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;

  const platformData = await fetchPlatform(slug);
  if (platformData) {
    return {
      title: platformData.platform.name,
      description: platformData.platform.description || `Watch videos on ${platformData.platform.name}`,
    };
  }

  const video = await fetchVideo(slug);
  if (!video) return { title: 'Not Found' };

  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const canonicalUrl = `${appUrl}/${video.slug}`;

  return {
    title: video.title,
    description: video.description.slice(0, 160),
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: video.title,
      description: video.description.slice(0, 160),
      url: canonicalUrl,
      siteName: BRAND_NAME,
      type: 'video.other',
      ...(video.staticThumbnailUrl ? { images: [{ url: video.staticThumbnailUrl }] } : {}),
    },
  };
}

export default async function RootSlugPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;

  const platformData = await fetchPlatform(slug, sp.category, sp.q);
  if (platformData) {
    return (
      <PlatformStorefront
        platform={platformData.platform}
        categories={platformData.categories}
        videos={platformData.videos}
        activeCategory={sp.category || ''}
        searchQuery={sp.q || ''}
      />
    );
  }

  const cookieStore = await cookies();
  const video = await fetchVideo(slug, cookieStore.toString());
  if (!video) {
    notFound();
  }

  const relatedRes = await apiFetch<{ data: VideoSummaryDTO[] }>(`/api/v1/videos/${video.id}/related`, {
    isServer: true,
  }).catch(() => ({ data: [] }));

  if (video.platform) {
    return (
      <PlatformWatchShell
        platform={video.platform}
        video={video}
        relatedVideos={relatedRes.data}
      />
    );
  }

  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 sm:px-6 sm:py-8 space-y-10">
        <WatchClient video={video} />

        {relatedRes.data.length > 0 && (
          <section>
            <h2 className="mb-3 text-sm font-semibold text-zinc-200">More to Watch</h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {relatedRes.data.map((item) => (
                <VideoCard key={item.id} video={item} />
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}
