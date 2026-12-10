import Link from 'next/link';
import { Play, Search, X } from 'lucide-react';
import type { VideoSummaryDTO } from '@ppv/shared';
import { VerticalFeedStorefront } from './VerticalFeedStorefront';
import { VideoCard } from './VideoCard';

export interface StorefrontProps {
  platform: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    templateId: string;
  };
  categories: Array<{ id: string; name: string; slug: string; videoCount: number }>;
  videos: VideoSummaryDTO[];
  activeCategory?: string;
  searchQuery?: string;
}

export function PlatformStorefront({
  platform,
  categories,
  videos,
  activeCategory = '',
  searchQuery = '',
}: StorefrontProps) {
  if (platform.templateId === 'vertical-feed') {
    return (
      <VerticalFeedStorefront
        platform={platform}
        categories={categories}
        videos={videos}
        activeCategory={activeCategory}
        searchQuery={searchQuery}
      />
    );
  }

  const isLight = platform.templateId === 'minimal-grid';
  const isSpotlight = platform.templateId === 'spotlight-pro';
  const spotlightVideo = isSpotlight && videos.length > 0 ? videos[0] : null;
  const gridVideos = spotlightVideo ? videos.slice(1) : videos;

  return (
    <div className={`min-h-screen flex flex-col ${isLight ? 'bg-[#fafafa] text-gray-900' : 'bg-[#0b0d10] text-zinc-100'}`}>
      {/* Storefront Header */}
      <header
        className={`sticky top-0 z-40 backdrop-blur-md border-b ${
          isLight ? 'bg-white/95 border-gray-200' : 'bg-[#0b0d10]/95 border-white/[0.08]'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href={`/${platform.slug}`} className="flex items-center gap-2 font-bold tracking-tight">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Play className="h-3.5 w-3.5 fill-current" />
            </span>
            <span className="text-sm sm:text-base">{platform.name}</span>
          </Link>

          <form action={`/${platform.slug}`} method="GET" className="flex-1 max-w-sm">
            <div className="relative flex items-center">
              <Search className={`pointer-events-none absolute left-3 h-4 w-4 ${isLight ? 'text-gray-400' : 'text-zinc-500'}`} />
              {activeCategory && <input type="hidden" name="category" value={activeCategory} />}
              <input
                type="search"
                name="q"
                defaultValue={searchQuery}
                placeholder={`Search ${platform.name}...`}
                className={`h-9 w-full rounded-full pl-9 pr-8 text-xs focus:outline-none ${
                  isLight
                    ? 'border border-gray-200 bg-gray-100 text-gray-900 focus:border-blue-600'
                    : 'border border-white/10 bg-[#181c24] text-white placeholder-zinc-500 focus:border-blue-500'
                }`}
              />
              {searchQuery && (
                <Link
                  href={`/${platform.slug}${activeCategory ? `?category=${encodeURIComponent(activeCategory)}` : ''}`}
                  aria-label="Clear search"
                  className="absolute right-2.5 text-zinc-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </form>

          <Link
            href="/access"
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${
              isLight
                ? 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                : 'border border-white/10 bg-[#181c24] text-zinc-200 hover:bg-[#222733]'
            }`}
          >
            My Access
          </Link>
        </div>

        {/* Platform Category Tabs */}
        {categories.length > 0 && (
          <div className={`border-t ${isLight ? 'border-gray-100' : 'border-white/[0.06]'}`}>
            <div className="mx-auto flex max-w-7xl items-center gap-6 overflow-x-auto no-scrollbar px-4 sm:px-6">
              <Link
                href={`/${platform.slug}`}
                className={`relative shrink-0 py-2.5 text-xs font-medium ${
                  !activeCategory
                    ? isLight
                      ? 'text-gray-900'
                      : 'text-white'
                    : isLight
                      ? 'text-gray-500'
                      : 'text-zinc-400'
                }`}
              >
                All
                {!activeCategory && (
                  <span className={`absolute inset-x-0 bottom-0 h-0.5 ${isLight ? 'bg-gray-900' : 'bg-white'}`} />
                )}
              </Link>
              {categories.map((cat) => {
                const active = activeCategory === cat.slug;
                return (
                  <Link
                    key={cat.id}
                    href={`/${platform.slug}?category=${encodeURIComponent(cat.slug)}`}
                    className={`relative shrink-0 py-2.5 text-xs font-medium ${
                      active
                        ? isLight
                          ? 'text-gray-900'
                          : 'text-white'
                        : isLight
                          ? 'text-gray-500'
                          : 'text-zinc-400'
                    }`}
                  >
                    {cat.name}
                    {active && (
                      <span className={`absolute inset-x-0 bottom-0 h-0.5 ${isLight ? 'bg-gray-900' : 'bg-white'}`} />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-7 space-y-6">
        {platform.description && (
          <p className={`text-xs max-w-2xl ${isLight ? 'text-gray-600' : 'text-zinc-400'}`}>{platform.description}</p>
        )}

        {/* Spotlight Pro Featured Banner */}
        {spotlightVideo && (
          <Link
            href={`/${spotlightVideo.slug}`}
            className="block overflow-hidden rounded-2xl border border-white/10 bg-[#12151b] hover:border-blue-500/40 transition-colors"
          >
            <div className="grid grid-cols-1 md:grid-cols-12">
              <div className="aspect-video md:col-span-7 bg-[#181c24] overflow-hidden">
                {spotlightVideo.staticThumbnailUrl && (
                  <img
                    src={spotlightVideo.staticThumbnailUrl}
                    alt={spotlightVideo.title}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="p-6 md:col-span-5 flex flex-col justify-center">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-400">Spotlight</span>
                <h2 className="mt-2 text-lg font-bold text-white">{spotlightVideo.title}</h2>
                <p className="mt-2 line-clamp-2 text-xs text-zinc-400">{spotlightVideo.description}</p>
                <span className="mt-4 inline-flex w-fit items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white">
                  <Play className="h-3.5 w-3.5 fill-current" /> Watch Now
                </span>
              </div>
            </div>
          </Link>
        )}

        {videos.length === 0 ? (
          <div
            className={`rounded-xl border p-10 text-center text-sm ${
              isLight ? 'border-gray-200 bg-white text-gray-500' : 'border-white/[0.08] bg-[#12151b] text-zinc-400'
            }`}
          >
            No published videos on {platform.name} yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {gridVideos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        )}
      </main>

      <footer className={`mt-12 border-t py-6 text-center text-xs ${isLight ? 'border-gray-200 text-gray-500' : 'border-white/[0.06] text-zinc-500'}`}>
        {platform.name} • Powered by <Link href="/" className="underline hover:text-blue-400">zambizaleo.online</Link>
      </footer>
    </div>
  );
}

