import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import type { VideoDetailDTO, VideoSummaryDTO } from '@ppv/shared';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { PlatformWatchShell } from '@/components/PlatformWatchShell';
import { VideoCard } from '@/components/VideoCard';
import { apiFetch, BRAND_NAME } from '@/lib/api';
import { WatchClient } from './WatchClient';

export const dynamic = 'force-dynamic';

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
  const video = await fetchVideo(slug);
  if (!video) {
    return { title: 'Video Not Found' };
  }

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
    twitter: {
      card: 'summary_large_image',
      title: video.title,
      description: video.description.slice(0, 160),
      ...(video.staticThumbnailUrl ? { images: [video.staticThumbnailUrl] } : {}),
    },
  };
}

export default async function WatchPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();

  const video = await fetchVideo(slug, cookieHeader);
  if (!video) {
    notFound();
  }

  const relatedRes = await apiFetch<{ data: VideoSummaryDTO[] }>(`/api/v1/videos/${video.id}/related`, {
    isServer: true,
  }).catch(() => ({ data: [] }));

  if (video.platform) {
    return (
      <>
        <PlatformWatchShell
          platform={video.platform}
          video={video}
          relatedVideos={relatedRes.data}
        />
      </>
    );
  }

  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: video.title,
    description: video.description,
    thumbnailUrl: video.staticThumbnailUrl || undefined,
    uploadDate: video.publishedAt || video.createdAt,
    url: `${appUrl}/${video.slug}`,
  };

  return (
    <>
      <Navbar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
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
