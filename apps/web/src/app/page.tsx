import Link from 'next/link';
import { Rocket, ArrowRight, Play } from 'lucide-react';
import type { PaginatedResponse, PublicBrandSettings, VideoSummaryDTO } from '@ppv/shared';
import { CategoryTabs, type CategoryTabItem } from '@/components/CategoryTabs';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { VideoCard } from '@/components/VideoCard';
import { apiFetch, BRAND_NAME, BRAND_TAGLINE } from '@/lib/api';

export const dynamic = 'force-dynamic';

interface PublicPlatform {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  templateId: string;
  videoCount: number;
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page || '1'));

  const [settings, categoriesRes, platformsRes, videosRes] = await Promise.all([
    apiFetch<PublicBrandSettings>('/api/v1/settings/public', { isServer: true }).catch(() => ({
      brandName: BRAND_NAME,
      brandTagline: BRAND_TAGLINE,
      supportEmail: '',
      currency: 'TZS' as const,
    })),
    apiFetch<{ data: CategoryTabItem[] }>('/api/v1/categories', { isServer: true }).catch(() => ({
      data: [],
    })),
    apiFetch<{ data: PublicPlatform[] }>('/api/v1/platforms', { isServer: true }).catch(() => ({
      data: [],
    })),
    apiFetch<PaginatedResponse<VideoSummaryDTO>>(`/api/v1/videos?sort=recent&page=${page}&limit=20`, {
      isServer: true,
    }).catch(() => ({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
    })),
  ]);

  return (
    <>
      <Navbar brandName={settings.brandName} />
      <CategoryTabs categories={categoriesRes.data} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-6 space-y-6">
        {/* Creator Marketplace CTA */}
        <section className="rounded-2xl border border-white/10 bg-gradient-to-r from-[#121620] via-[#151b28] to-[#121620] p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-base sm:text-lg font-bold text-white">Launch Your Own Video Platform</h1>
            <p className="mt-1 text-xs text-zinc-400">
              Pick a template, upload videos, sell in TZS, and cash out directly—payments & streaming handled for you.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/creator/register"
              className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors"
            >
              <Rocket className="h-3.5 w-3.5" />
              Create Platform
            </Link>
            <Link
              href="/creator/login"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#181c24] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-[#222733] transition-colors"
            >
              Creator Studio <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        {/* Active Creator Platforms */}
        {platformsRes.data.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Creator Platforms</h2>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {platformsRes.data.map((p) => (
                <Link
                  key={p.id}
                  href={`/${p.slug}`}
                  className="shrink-0 rounded-xl border border-white/10 bg-[#12151b] px-4 py-3 hover:border-blue-500/40 transition-colors min-w-[170px]"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-600/20 text-blue-400">
                      <Play className="h-3 w-3 fill-current" />
                    </span>
                    <span className="text-xs font-semibold text-white truncate">{p.name}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-zinc-500">
                    /{p.slug} • {p.videoCount} videos
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Video Feed */}
        {videosRes.data.length === 0 ? (
          <div className="mt-8 rounded-xl border border-white/[0.08] bg-[#12151b] p-10 text-center">
            <p className="text-sm font-medium text-zinc-200">No published videos yet</p>
            <p className="mt-1 text-xs text-zinc-500">Create a platform or publish videos to appear here.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {videosRes.data.map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>
        )}

        {videosRes.pagination.totalPages > 1 && (
          <div className="mt-8 flex items-center justify-center gap-3 text-xs font-medium">
            {page > 1 && (
              <Link
                href={`/?page=${page - 1}`}
                className="rounded-full border border-white/10 bg-[#181c24] px-4 py-1.5 text-zinc-200 hover:bg-[#222733]"
              >
                Previous
              </Link>
            )}
            <span className="text-zinc-500">
              Page {videosRes.pagination.page} of {videosRes.pagination.totalPages}
            </span>
            {page < videosRes.pagination.totalPages && (
              <Link
                href={`/?page=${page + 1}`}
                className="rounded-full border border-white/10 bg-[#181c24] px-4 py-1.5 text-zinc-200 hover:bg-[#222733]"
              >
                Next
              </Link>
            )}
          </div>
        )}
      </main>

      <Footer brandName={settings.brandName} />
    </>
  );
}
