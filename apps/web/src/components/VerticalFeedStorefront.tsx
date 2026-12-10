'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Play,
  Search,
  X,
  Share2,
  Lock,
  Home,
  LayoutGrid,
  KeyRound,
  Check,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import { formatTzs, type VideoSummaryDTO } from '@ppv/shared';

interface VerticalFeedProps {
  platform: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
  };
  categories: Array<{ id: string; name: string; slug: string; videoCount: number }>;
  videos: VideoSummaryDTO[];
  activeCategory?: string;
  searchQuery?: string;
}

export function VerticalFeedStorefront({
  platform,
  categories,
  videos,
  activeCategory = '',
  searchQuery = '',
}: VerticalFeedProps) {
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(Boolean(searchQuery));
  const [q, setQ] = useState(searchQuery);
  const [catsOpen, setCatsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = q.trim();
    const params = new URLSearchParams();
    if (trimmed) params.set('q', trimmed);
    if (activeCategory) params.set('category', activeCategory);
    const qs = params.toString();
    router.push(`/${platform.slug}${qs ? `?${qs}` : ''}`);
  };

  const clearSearch = () => {
    setQ('');
    setSearchOpen(false);
    router.push(`/${platform.slug}${activeCategory ? `?category=${encodeURIComponent(activeCategory)}` : ''}`);
  };

  const handleShare = async (video: VideoSummaryDTO) => {
    const url = `${window.location.origin}/${video.slug}`;
    if (navigator.share) {
      await navigator.share({ title: video.title, url }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(url);
      setCopiedId(video.id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  return (
    <div className="min-h-dvh bg-[#07080d] text-white flex flex-col items-center justify-center">
      {/* Mobile-first full-height stage (centered phone frame on desktop) */}
      <div className="relative flex h-dvh w-full max-w-[440px] flex-col overflow-hidden bg-[#0e1017] md:h-[92dvh] md:rounded-[28px] md:border md:border-white/15 md:shadow-2xl">
        {/* Top Overlay Header */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/80 via-black/40 to-transparent px-4 pt-4 pb-6">
          <div className="pointer-events-auto flex items-center justify-between gap-2">
            <Link href={`/${platform.slug}`} className="text-sm font-bold tracking-tight text-white truncate">
              {platform.name}
            </Link>

            <span className="text-xs font-semibold text-white/90">
              {activeCategory ? activeCategory.replace(/-/g, ' ') : 'For You'}
            </span>

            <button
              type="button"
              onClick={() => setSearchOpen(!searchOpen)}
              aria-label="Search videos"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md hover:bg-white/20"
            >
              {searchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
            </button>
          </div>

          {/* Expandable Working Search Bar */}
          {searchOpen && (
            <form onSubmit={handleSearch} className="pointer-events-auto mt-3 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  autoFocus
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={`Search ${platform.name}...`}
                  className="h-9 w-full rounded-full border border-white/20 bg-black/70 pl-8 pr-8 text-xs text-white placeholder-zinc-400 backdrop-blur-md focus:border-purple-400 focus:outline-none"
                />
                {q && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="h-9 rounded-full bg-purple-600 px-3.5 text-xs font-medium text-white hover:bg-purple-500"
              >
                Go
              </button>
            </form>
          )}

          {/* Optional Category Drawer */}
          {catsOpen && categories.length > 0 && (
            <div className="pointer-events-auto mt-3 flex flex-wrap gap-1.5 rounded-2xl border border-white/15 bg-black/80 p-3 backdrop-blur-md">
              <Link
                href={`/${platform.slug}`}
                onClick={() => setCatsOpen(false)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                  !activeCategory ? 'bg-purple-600 text-white' : 'bg-white/10 text-zinc-300'
                }`}
              >
                All
              </Link>
              {categories.map((c) => (
                <Link
                  key={c.id}
                  href={`/${platform.slug}?category=${encodeURIComponent(c.slug)}`}
                  onClick={() => setCatsOpen(false)}
                  className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                    activeCategory === c.slug ? 'bg-purple-600 text-white' : 'bg-white/10 text-zinc-300'
                  }`}
                >
                  {c.name}
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Vertical Snap-Scroll Feed */}
        <div className="flex-1 overflow-y-scroll snap-y snap-mandatory no-scrollbar">
          {videos.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <p className="text-sm font-medium text-zinc-200">No videos found</p>
              <p className="mt-1 text-xs text-zinc-400">
                {searchQuery ? `No results for "${searchQuery}".` : `No published videos on ${platform.name} yet.`}
              </p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={clearSearch}
                  className="mt-4 rounded-full bg-purple-600 px-4 py-2 text-xs font-medium text-white"
                >
                  Clear Search
                </button>
              )}
            </div>
          ) : (
            videos.map((video, idx) => (
              <section
                key={video.id}
                className="relative h-full w-full shrink-0 snap-start snap-always overflow-hidden bg-[#141622]"
              >
                {/* Background Poster / Animated Preview */}
                {video.staticThumbnailUrl ? (
                  <img
                    src={video.staticThumbnailUrl}
                    alt={video.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-purple-950/60 via-[#12151b] to-[#0b0d10]" />
                )}

                {/* Bottom Gradient */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/30" />

                {/* Center Play Trigger */}
                <Link
                  href={`/${video.slug}`}
                  aria-label={`Watch ${video.title}`}
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/40 border border-white/25 text-white backdrop-blur-sm transition-transform hover:scale-105">
                    <Play className="h-7 w-7 fill-current ml-0.5" />
                  </span>
                </Link>

                {/* Right-Side Action Rail (matching reference UI) */}
                <div className="absolute right-3 bottom-24 z-20 flex flex-col items-center gap-4">
                  <button
                    type="button"
                    onClick={() => handleShare(video)}
                    className="flex flex-col items-center gap-1 text-white"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/40 backdrop-blur-md hover:bg-black/60">
                      {copiedId === video.id ? <Check className="h-5 w-5 text-emerald-400" /> : <Share2 className="h-5 w-5" />}
                    </span>
                    <span className="text-[10px] font-medium text-zinc-200">
                      {copiedId === video.id ? 'Copied' : 'Share'}
                    </span>
                  </button>

                  <Link href={`/${video.slug}`} className="flex flex-col items-center gap-1 text-white">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-600/90 backdrop-blur-md">
                      {video.accessType === 'PAID' ? <Lock className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                    </span>
                    <span className="text-[10px] font-semibold text-zinc-100">
                      {video.accessType === 'PAID' ? formatTzs(video.priceTzs) : 'Free'}
                    </span>
                  </Link>

                  {videos.length > 1 && (
                    <div className="hidden md:flex flex-col items-center gap-1 text-white/50 text-[10px]">
                      <ChevronUp className="h-4 w-4" />
                      <span>
                        {idx + 1}/{videos.length}
                      </span>
                      <ChevronDown className="h-4 w-4" />
                    </div>
                  )}
                </div>

                {/* Bottom-Left Title & Glassmorphic CTA Pill (matching screenshot) */}
                <div className="absolute inset-x-0 bottom-4 z-20 px-4 pr-16 space-y-2.5">
                  <div>
                    <p className="text-sm font-bold text-white line-clamp-1 drop-shadow">{video.title}</p>
                    <p className="mt-0.5 text-xs text-zinc-300 line-clamp-1">
                      {video.category?.name ? `${video.category.name} • ` : ''}
                      {video.description}
                    </p>
                  </div>

                  <Link
                    href={`/${video.slug}`}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/20 text-xs font-semibold text-white backdrop-blur-md hover:bg-white/30 transition-colors"
                  >
                    {video.accessType === 'PAID' ? (
                      <>
                        <Lock className="h-3.5 w-3.5" /> Lipia • {formatTzs(video.priceTzs)}
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" /> Watch Now
                      </>
                    )}
                  </Link>
                </div>
              </section>
            ))
          )}
        </div>

        {/* Bottom Navigation Bar (matching dark bottom bar in screenshot) */}
        <nav className="z-30 grid grid-cols-4 border-t border-white/10 bg-[#151722] px-2 py-2 text-[10px] font-medium text-zinc-400">
          <Link
            href={`/${platform.slug}`}
            className="flex flex-col items-center gap-1 text-purple-400"
          >
            <Home className="h-4 w-4" />
            <span>Home</span>
          </Link>

          <button
            type="button"
            onClick={() => setCatsOpen(!catsOpen)}
            className="flex flex-col items-center gap-1 hover:text-white"
          >
            <LayoutGrid className="h-4 w-4" />
            <span>Categories</span>
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen(!searchOpen)}
            className="flex flex-col items-center gap-1 hover:text-white"
          >
            <Search className="h-4 w-4" />
            <span>Search</span>
          </button>

          <Link href="/access" className="flex flex-col items-center gap-1 hover:text-white">
            <KeyRound className="h-4 w-4" />
            <span>My Access</span>
          </Link>
        </nav>
      </div>
    </div>
  );
}

