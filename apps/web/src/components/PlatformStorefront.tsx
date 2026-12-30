import Link from 'next/link';
import { Play, Search, X, Lock, Sparkles, Radio, Crown, Film, ArrowUpRight } from 'lucide-react';
import { formatDuration, formatTzs, type VideoSummaryDTO } from '@ppv/shared';
import { PwaHeaderActions } from './PwaManager';
import { VerticalFeedStorefront } from './VerticalFeedStorefront';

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

interface TemplateVisuals {
  pageBg: string;
  headerBg: string;
  headerBorder: string;
  brandIconBg: string;
  brandTitleClass: string;
  searchInput: string;
  accessBtn: string;
  catActive: string;
  catInactive: string;
  catUnderline: string;
  cardClass: string;
  cardMediaAspect: string;
  cardTitleClass: string;
  cardMetaClass: string;
  paidBadge: string;
  freeBadge: string;
  heroBtn: string;
  heroEyebrow: string;
  footerClass: string;
}

function getStorefrontVisuals(templateId: string): TemplateVisuals {
  switch (templateId) {
    case 'minimal-grid':
      return {
        pageBg: 'bg-[#faf9f6] text-stone-900',
        headerBg: 'bg-[#faf9f6]/95',
        headerBorder: 'border-stone-200',
        brandIconBg: 'bg-stone-900 text-white rounded-full',
        brandTitleClass: 'font-serif tracking-tight text-stone-900',
        searchInput:
          'border border-stone-200 bg-white text-stone-900 placeholder-stone-400 focus:border-stone-900',
        accessBtn: 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-100',
        catActive: 'text-stone-900 font-semibold',
        catInactive: 'text-stone-500 hover:text-stone-800',
        catUnderline: 'bg-stone-900',
        cardClass:
          'rounded-xl border border-stone-200 bg-white hover:border-stone-400 hover:shadow-md transition-all',
        cardMediaAspect: 'aspect-[4/3] bg-stone-100',
        cardTitleClass: 'font-serif text-stone-900 group-hover:text-stone-600',
        cardMetaClass: 'text-stone-500',
        paidBadge: 'bg-stone-900 text-white',
        freeBadge: 'bg-white/95 text-emerald-700 border border-emerald-200',
        heroBtn: 'bg-stone-900 text-white hover:bg-stone-800',
        heroEyebrow: 'text-stone-500',
        footerClass: 'border-stone-200 text-stone-500',
      };
    case 'spotlight-pro':
      return {
        pageBg: 'bg-[#070913] text-slate-100',
        headerBg: 'bg-[#070913]/90',
        headerBorder: 'border-cyan-500/15',
        brandIconBg: 'bg-gradient-to-br from-cyan-400 to-blue-600 text-slate-950 rounded-xl',
        brandTitleClass: 'font-bold tracking-tight text-white',
        searchInput:
          'border border-cyan-500/20 bg-[#0e1429] text-white placeholder-slate-400 focus:border-cyan-400',
        accessBtn: 'border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20',
        catActive: 'text-cyan-300 font-semibold',
        catInactive: 'text-slate-400 hover:text-slate-200',
        catUnderline: 'bg-cyan-400',
        cardClass:
          'rounded-2xl border border-white/10 bg-[#0d1224] hover:border-cyan-400/50 hover:shadow-[0_0_25px_-10px_rgba(6,182,212,0.4)] transition-all',
        cardMediaAspect: 'aspect-video bg-[#121933]',
        cardTitleClass: 'text-slate-100 group-hover:text-cyan-300',
        cardMetaClass: 'text-slate-400',
        paidBadge: 'bg-cyan-400 text-slate-950 font-bold',
        freeBadge: 'bg-slate-950/80 text-emerald-400 border border-emerald-500/30',
        heroBtn: 'bg-cyan-400 text-slate-950 hover:bg-cyan-300 font-semibold',
        heroEyebrow: 'text-cyan-400',
        footerClass: 'border-white/10 text-slate-500',
      };
    case 'creator-vault':
      return {
        pageBg: 'bg-[#060d0a] text-emerald-50',
        headerBg: 'bg-[#060d0a]/95',
        headerBorder: 'border-emerald-500/15',
        brandIconBg: 'bg-emerald-500 text-slate-950 rounded-lg',
        brandTitleClass: 'font-bold tracking-wide text-emerald-50',
        searchInput:
          'border border-emerald-500/20 bg-[#0b1913] text-white placeholder-emerald-200/40 focus:border-emerald-400',
        accessBtn: 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20',
        catActive: 'text-emerald-300 font-semibold',
        catInactive: 'text-emerald-100/50 hover:text-emerald-100',
        catUnderline: 'bg-emerald-400',
        cardClass:
          'rounded-2xl border border-emerald-500/15 bg-[#0b1510] hover:border-emerald-400/45 transition-all',
        cardMediaAspect: 'aspect-[4/5] bg-[#102119]',
        cardTitleClass: 'text-emerald-50 group-hover:text-emerald-300',
        cardMetaClass: 'text-emerald-200/60',
        paidBadge: 'bg-emerald-400 text-slate-950 font-bold',
        freeBadge: 'bg-black/75 text-emerald-300 border border-emerald-500/30',
        heroBtn: 'bg-emerald-400 text-slate-950 hover:bg-emerald-300 font-semibold',
        heroEyebrow: 'text-emerald-400',
        footerClass: 'border-emerald-500/15 text-emerald-200/40',
      };
    case 'retro-tv':
      return {
        pageBg: 'bg-[#11090d] text-rose-50',
        headerBg: 'bg-[#11090d]/95',
        headerBorder: 'border-rose-500/20',
        brandIconBg: 'bg-rose-500 text-white rounded-md',
        brandTitleClass: 'font-bold tracking-tight uppercase text-rose-50',
        searchInput:
          'border border-rose-500/20 bg-[#1c1015] text-white placeholder-rose-200/40 focus:border-rose-400',
        accessBtn: 'border border-rose-500/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20',
        catActive: 'text-rose-400 font-semibold',
        catInactive: 'text-rose-100/55 hover:text-rose-100',
        catUnderline: 'bg-rose-500',
        cardClass:
          'rounded-xl border border-rose-500/15 bg-[#190e13] hover:border-rose-400/50 transition-all',
        cardMediaAspect: 'aspect-video bg-[#25151c]',
        cardTitleClass: 'text-rose-50 group-hover:text-rose-300',
        cardMetaClass: 'text-rose-200/55',
        paidBadge: 'bg-rose-500 text-white font-semibold',
        freeBadge: 'bg-black/75 text-emerald-300 border border-white/15',
        heroBtn: 'bg-rose-500 text-white hover:bg-rose-400 font-semibold',
        heroEyebrow: 'text-rose-400',
        footerClass: 'border-rose-500/15 text-rose-200/40',
      };
    case 'cinema-dark':
    default:
      return {
        pageBg: 'bg-[#07080c] text-zinc-100',
        headerBg: 'bg-[#07080c]/95',
        headerBorder: 'border-amber-500/15',
        brandIconBg: 'bg-amber-500 text-black rounded-lg',
        brandTitleClass: 'font-bold tracking-tight text-white',
        searchInput:
          'border border-white/10 bg-[#12141c] text-white placeholder-zinc-500 focus:border-amber-400',
        accessBtn: 'border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20',
        catActive: 'text-amber-400 font-semibold',
        catInactive: 'text-zinc-400 hover:text-zinc-200',
        catUnderline: 'bg-amber-400',
        cardClass:
          'rounded-xl border border-white/10 bg-[#101218] hover:border-amber-400/45 transition-all',
        cardMediaAspect: 'aspect-video bg-[#171a24]',
        cardTitleClass: 'text-zinc-100 group-hover:text-amber-300',
        cardMetaClass: 'text-zinc-400',
        paidBadge: 'bg-amber-500 text-black font-bold',
        freeBadge: 'bg-black/75 text-emerald-400 border border-emerald-500/30',
        heroBtn: 'bg-amber-500 text-black hover:bg-amber-400 font-semibold',
        heroEyebrow: 'text-amber-400',
        footerClass: 'border-white/10 text-zinc-500',
      };
  }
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

  const v = getStorefrontVisuals(platform.templateId);
  const isLight = platform.templateId === 'minimal-grid';
  const showHero = !searchQuery && !activeCategory && videos.length > 0;
  const heroVideo = showHero ? videos[0] : null;
  const listVideos = heroVideo && videos.length > 1 ? videos.slice(1) : videos;

  const BrandIcon =
    platform.templateId === 'creator-vault'
      ? Crown
      : platform.templateId === 'retro-tv'
        ? Radio
        : platform.templateId === 'spotlight-pro'
          ? Sparkles
          : platform.templateId === 'cinema-dark'
            ? Film
            : Play;

  return (
    <div className={`min-h-screen flex flex-col ${v.pageBg}`}>
      {/* Template-Branded Header */}
      <header className={`sticky top-0 z-40 backdrop-blur-md border-b ${v.headerBg} ${v.headerBorder}`}>
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href={`/${platform.slug}`} className="flex items-center gap-2.5 min-w-0">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center ${v.brandIconBg}`}>
              <BrandIcon className="h-4 w-4" />
            </span>
            <span className={`truncate text-sm sm:text-base ${v.brandTitleClass}`}>{platform.name}</span>
            {platform.templateId === 'retro-tv' && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-400">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
                On Air
              </span>
            )}
          </Link>

          <form action={`/${platform.slug}`} method="GET" className="flex-1 max-w-sm">
            <div className="relative flex items-center">
              <Search
                className={`pointer-events-none absolute left-3 h-3.5 w-3.5 ${
                  isLight ? 'text-stone-400' : 'text-zinc-400'
                }`}
              />
              {activeCategory && <input type="hidden" name="category" value={activeCategory} />}
              <input
                type="search"
                name="q"
                defaultValue={searchQuery}
                placeholder={`Search ${platform.name}...`}
                className={`h-9 w-full rounded-full pl-9 pr-8 text-xs focus:outline-none ${v.searchInput}`}
              />
              {searchQuery && (
                <Link
                  href={`/${platform.slug}${activeCategory ? `?category=${encodeURIComponent(activeCategory)}` : ''}`}
                  aria-label="Clear search"
                  className="absolute right-2.5 text-zinc-400 hover:text-current"
                >
                  <X className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </form>

          <div className="flex shrink-0 items-center gap-2">
            <PwaHeaderActions platformId={platform.id} />
            <Link
              href="/access"
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${v.accessBtn}`}
            >
              My Access
            </Link>
          </div>
        </div>

        {/* Category Tabs */}
        {categories.length > 0 && (
          <div className={`border-t ${v.headerBorder}`}>
            <div className="mx-auto flex max-w-7xl items-center gap-6 overflow-x-auto no-scrollbar px-4 sm:px-6">
              <Link
                href={`/${platform.slug}`}
                className={`relative shrink-0 py-2.5 text-xs transition-colors ${
                  !activeCategory ? v.catActive : v.catInactive
                }`}
              >
                All
                {!activeCategory && <span className={`absolute inset-x-0 bottom-0 h-0.5 ${v.catUnderline}`} />}
              </Link>
              {categories.map((cat) => {
                const active = activeCategory === cat.slug;
                return (
                  <Link
                    key={cat.id}
                    href={`/${platform.slug}?category=${encodeURIComponent(cat.slug)}`}
                    className={`relative shrink-0 py-2.5 text-xs transition-colors ${
                      active ? v.catActive : v.catInactive
                    }`}
                  >
                    {cat.name}
                    {active && <span className={`absolute inset-x-0 bottom-0 h-0.5 ${v.catUnderline}`} />}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 space-y-8">
        {/* Platform Intro */}
        {platform.description && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={`text-xs sm:text-sm max-w-2xl ${v.cardMetaClass}`}>{platform.description}</p>
            <span className={`text-[11px] font-medium ${v.cardMetaClass}`}>{videos.length} releases</span>
          </div>
        )}

        {/* Featured Hero Showcase (distinct per template) */}
        {heroVideo && (
          <Link
            href={`/${heroVideo.slug}`}
            className={`group block overflow-hidden rounded-2xl border transition-all ${
              isLight
                ? 'border-stone-200 bg-white hover:border-stone-400 shadow-sm'
                : 'border-white/10 bg-white/[0.03] hover:border-white/25'
            }`}
          >
            <div className="grid grid-cols-1 md:grid-cols-12">
              <div className="relative aspect-video md:col-span-7 overflow-hidden bg-black">
                {heroVideo.staticThumbnailUrl ? (
                  <img
                    src={heroVideo.staticThumbnailUrl}
                    alt={heroVideo.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-zinc-600">
                    <Play className="h-12 w-12" />
                  </div>
                )}
                <div className="absolute top-3 left-3">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] shadow ${heroVideo.accessType === 'PAID' ? v.paidBadge : v.freeBadge}`}>
                    {heroVideo.accessType === 'PAID' ? (
                      <>
                        <Lock className="h-3 w-3" /> {formatTzs(heroVideo.priceTzs)}
                      </>
                    ) : (
                      'Free'
                    )}
                  </span>
                </div>
              </div>
              <div className="p-5 sm:p-7 md:col-span-5 flex flex-col justify-center">
                <span className={`text-[11px] font-bold uppercase tracking-widest ${v.heroEyebrow}`}>
                  {platform.templateId === 'creator-vault'
                    ? 'VIP Vault Feature'
                    : platform.templateId === 'retro-tv'
                      ? 'Now Broadcasting'
                      : platform.templateId === 'minimal-grid'
                        ? 'Editor’s Pick'
                        : 'Featured Premiere'}
                </span>
                <h1 className={`mt-2 text-lg sm:text-2xl font-bold leading-snug ${v.cardTitleClass}`}>
                  {heroVideo.title}
                </h1>
                <p className={`mt-2 line-clamp-3 text-xs sm:text-sm leading-relaxed ${v.cardMetaClass}`}>
                  {heroVideo.description}
                </p>
                <div className="mt-5 flex items-center gap-3">
                  <span className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs transition-colors ${v.heroBtn}`}>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    {heroVideo.accessType === 'PAID' ? `Watch • ${formatTzs(heroVideo.priceTzs)}` : 'Watch Now'}
                  </span>
                  <span className={`text-xs ${v.cardMetaClass}`}>{formatDuration(heroVideo.durationSeconds)}</span>
                </div>
              </div>
            </div>
          </Link>
        )}

        {/* Catalog Grid */}
        {videos.length === 0 ? (
          <div className={`rounded-2xl border p-12 text-center text-sm ${v.headerBorder} ${v.cardMetaClass}`}>
            {searchQuery ? `No videos matching "${searchQuery}".` : 'No videos published on this platform yet.'}
          </div>
        ) : (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className={`text-xs font-bold uppercase tracking-wider ${v.cardMetaClass}`}>
                {searchQuery
                  ? `Search Results (${videos.length})`
                  : activeCategory
                    ? activeCategory.replace(/-/g, ' ')
                    : platform.templateId === 'retro-tv'
                      ? 'Channel Schedule & Episodes'
                      : platform.templateId === 'creator-vault'
                        ? 'Vault Collection'
                        : 'All Releases'}
              </h2>
            </div>

            <div
              className={`grid gap-4 ${
                platform.templateId === 'creator-vault'
                  ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {listVideos.map((video, idx) => (
                <Link key={video.id} href={`/${video.slug}`} className={`group block overflow-hidden ${v.cardClass}`}>
                  <div className={`relative w-full overflow-hidden ${v.cardMediaAspect}`}>
                    {video.staticThumbnailUrl ? (
                      <img
                        src={video.staticThumbnailUrl}
                        alt={video.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center opacity-30">
                        <Play className="h-10 w-10" />
                      </div>
                    )}

                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 to-transparent" />

                    <span
                      className={`absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] shadow-sm ${
                        video.accessType === 'PAID' ? v.paidBadge : v.freeBadge
                      }`}
                    >
                      {video.accessType === 'PAID' && <Lock className="h-2.5 w-2.5" />}
                      {video.accessType === 'PAID' ? formatTzs(video.priceTzs) : 'Free'}
                    </span>

                    {video.durationSeconds > 0 && (
                      <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
                        {formatDuration(video.durationSeconds)}
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className={`line-clamp-2 text-sm font-semibold leading-snug transition-colors ${v.cardTitleClass}`}>
                        {platform.templateId === 'retro-tv' ? `EP ${idx + 1} • ` : ''}
                        {video.title}
                      </h3>
                      <ArrowUpRight className={`h-4 w-4 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity ${v.heroEyebrow}`} />
                    </div>
                    <div className={`flex items-center justify-between text-[11px] ${v.cardMetaClass}`}>
                      <span className="truncate">{video.category?.name || platform.name}</span>
                      <span className="shrink-0 font-medium">
                        {video.accessType === 'FREE' ? 'Free' : formatTzs(video.priceTzs)}
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className={`border-t py-6 text-center text-xs ${v.footerClass}`}>
        <div className="mx-auto max-w-7xl px-4 flex flex-wrap items-center justify-between gap-2">
          <span>{platform.name}</span>
          <Link href="/access" className="hover:underline">
            Recover Purchased Access
          </Link>
        </div>
      </footer>
    </div>
  );
}
