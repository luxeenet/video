'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Crown,
  Download,
  Film,
  Loader2,
  Lock,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { formatDuration, formatTzs, type PlatformSummaryDTO, type VideoDetailDTO, type VideoSummaryDTO } from '@ppv/shared';
import { PurchaseModal } from '@/components/PurchaseModal';
import { ShareControls } from '@/components/ShareControls';
import { VideoPlayer } from '@/components/VideoPlayer';
import { apiFetch } from '@/lib/api';
import { getPlayerTheme } from '@/lib/templates';

interface PlatformWatchShellProps {
  platform: PlatformSummaryDTO;
  video: VideoDetailDTO;
  relatedVideos: VideoSummaryDTO[];
}

export function PlatformWatchShell({ platform, video, relatedVideos }: PlatformWatchShellProps) {
  const [manifestUrl, setManifestUrl] = useState<string | null>(null);
  const [loadingStream, setLoadingStream] = useState(video.hasAccess);
  const [showPurchase, setShowPurchase] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);

  const tpl = platform.templateId;
  const isLight = tpl === 'minimal-grid';
  const isSplitPlaylist = tpl === 'spotlight-pro' || tpl === 'retro-tv';
  const isVerticalStage = tpl === 'vertical-feed';
  const playerTheme = getPlayerTheme(tpl);

  const authorizePlayback = async () => {
    setLoadingStream(true);
    setStreamError(null);
    try {
      const res = await apiFetch<{ data: { manifestUrl: string } }>('/api/v1/playback/authorize', {
        method: 'POST',
        body: JSON.stringify({ videoId: video.id }),
      });
      setManifestUrl(res.data.manifestUrl);
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : 'Unable to authorize playback');
    } finally {
      setLoadingStream(false);
    }
  };

  useEffect(() => {
    if (video.hasAccess) {
      authorizePlayback();
    } else {
      setLoadingStream(false);
    }
  }, [video.id, video.hasAccess]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const res = await apiFetch<{ data: { downloadUrl: string } }>('/api/v1/playback/download-authorize', {
        method: 'POST',
        body: JSON.stringify({ videoId: video.id }),
      });
      window.location.href = res.data.downloadUrl;
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : 'Unable to start download');
    } finally {
      setDownloading(false);
    }
  };

  const recordView = () => {
    apiFetch(`/api/v1/videos/${video.id}/view`, { method: 'POST' }).catch(() => {});
  };

  const pageBg =
    tpl === 'minimal-grid'
      ? 'bg-[#faf9f6] text-stone-900'
      : tpl === 'spotlight-pro'
        ? 'bg-[#070913] text-slate-100'
        : tpl === 'creator-vault'
          ? 'bg-[#060d0a] text-emerald-50'
          : tpl === 'retro-tv'
            ? 'bg-[#11090d] text-rose-50'
            : tpl === 'vertical-feed'
              ? 'bg-[#07080d] text-white'
              : 'bg-[#07080c] text-zinc-100';

  const surfaceClass = isLight
    ? 'border-stone-200 bg-white'
    : tpl === 'spotlight-pro'
      ? 'border-cyan-500/15 bg-[#0d1224]'
      : tpl === 'creator-vault'
        ? 'border-emerald-500/15 bg-[#0b1510]'
        : tpl === 'retro-tv'
          ? 'border-rose-500/15 bg-[#190e13]'
          : tpl === 'vertical-feed'
            ? 'border-purple-500/20 bg-[#12131d]'
            : 'border-amber-500/15 bg-[#101218]';

  const mutedText = isLight ? 'text-stone-500' : 'text-zinc-400';

  const BrandIcon =
    tpl === 'creator-vault'
      ? Crown
      : tpl === 'retro-tv'
        ? Radio
        : tpl === 'spotlight-pro'
          ? Sparkles
          : tpl === 'cinema-dark'
            ? Film
            : Play;

  const ctaBtnClass =
    tpl === 'cinema-dark'
      ? 'bg-amber-500 text-black hover:bg-amber-400 font-semibold'
      : tpl === 'minimal-grid'
        ? 'bg-stone-900 text-white hover:bg-stone-800 font-medium'
        : tpl === 'spotlight-pro'
          ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300 font-semibold'
          : tpl === 'creator-vault'
            ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300 font-semibold'
            : tpl === 'retro-tv'
              ? 'bg-rose-500 text-white hover:bg-rose-400 font-semibold'
              : 'bg-purple-600 text-white hover:bg-purple-500 font-semibold';

  const playerStage = (
    <div className={`overflow-hidden rounded-2xl border bg-black flex items-center justify-center ${playerTheme.frameClass}`}>
      {manifestUrl ? (
        <VideoPlayer
          videoId={video.id}
          manifestUrl={manifestUrl}
          posterUrl={video.staticThumbnailUrl}
          templateId={tpl}
          onViewRecorded={recordView}
        />
      ) : loadingStream ? (
        <div className="flex aspect-video w-full items-center justify-center bg-black text-white">
          <Loader2 className="h-8 w-8 animate-spin opacity-80" />
        </div>
      ) : (
        <div
          className={`relative w-full ${
            isVerticalStage ? 'min-h-[460px] aspect-[9/14] max-h-[78vh]' : 'min-h-[340px] sm:min-h-[420px] sm:aspect-video max-h-[78vh]'
          } bg-[#0b0d12] overflow-hidden flex items-center justify-center`}
        >
          {video.staticThumbnailUrl && !thumbFailed && (
            <>
              <img
                src={video.staticThumbnailUrl}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover blur-2xl scale-110 opacity-40"
              />
              <img
                src={video.staticThumbnailUrl}
                alt={video.title}
                onError={() => setThumbFailed(true)}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain opacity-60"
              />
            </>
          )}
          <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-white bg-gradient-to-t from-black/85 via-black/45 to-black/45">
            <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-black/75 p-5 sm:p-6 backdrop-blur-md shadow-2xl">
              <Lock className="mx-auto h-7 w-7 opacity-90" />
              <h2 className="mt-3 text-base font-semibold">
                {video.accessType === 'FREE' ? 'Ready to Watch' : `Lipia ${formatTzs(video.priceTzs)}`}
              </h2>
              <p className="mt-1.5 text-xs text-zinc-300">
                {streamError || 'Lipia mara moja kutazama video hii.'}
              </p>
              {video.accessType === 'FREE' ? (
                <button
                  type="button"
                  onClick={authorizePlayback}
                  className={`mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm transition-colors ${ctaBtnClass}`}
                >
                  <Play className="h-4 w-4 fill-current" />
                  Watch Free
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPurchase(true)}
                  className={`mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm transition-colors ${ctaBtnClass}`}
                >
                  <Lock className="h-4 w-4" />
                  Lipia • {formatTzs(video.priceTzs)}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const detailsCard = (
    <div className={`rounded-2xl border p-5 sm:p-6 ${surfaceClass}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className={`flex flex-wrap items-center gap-2 text-xs ${mutedText}`}>
            <span className="font-semibold text-current">{platform.name}</span>
            {video.category && (
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${isLight ? 'bg-stone-100 text-stone-700' : 'bg-white/10 text-zinc-200'}`}>
                {video.category.name}
              </span>
            )}
            {video.durationSeconds > 0 && <span>{formatDuration(video.durationSeconds)}</span>}
          </div>
          <h1 className={`text-lg sm:text-2xl font-bold ${isLight ? 'font-serif text-stone-900' : ''}`}>
            {video.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(video.hasAccess || manifestUrl) && (
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-colors disabled:opacity-60 ${
                isLight
                  ? 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-100'
                  : 'border border-white/15 bg-white/5 text-white hover:bg-white/10'
              }`}
            >
              {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              Download
            </button>
          )}
          <ShareControls title={video.title} slug={video.slug} />
        </div>
      </div>

      {video.description && (
        <p className={`mt-4 whitespace-pre-line text-xs sm:text-sm leading-relaxed ${mutedText}`}>
          {video.description}
        </p>
      )}

      {video.hasAccess && video.accessType === 'PAID' && (
        <div className={`mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium ${isLight ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'}`}>
          <ShieldCheck className="h-3.5 w-3.5" />
          Unlocked
        </div>
      )}
    </div>
  );

  return (
    <div className={`min-h-screen flex flex-col ${pageBg}`}>
      {/* Creator Platform Header (No Main Platform Navbar) */}
      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-md ${
          isLight ? 'border-stone-200 bg-[#faf9f6]/95' : 'border-white/10 bg-black/75'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={`/${platform.slug}`}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                isLight ? 'bg-stone-100 text-stone-800 hover:bg-stone-200' : 'bg-white/10 text-white hover:bg-white/15'
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="truncate max-w-[140px] sm:max-w-xs">{platform.name}</span>
            </Link>
            <span className="hidden sm:inline-flex items-center gap-1 text-xs opacity-60">
              <BrandIcon className="h-3.5 w-3.5" />
              {tpl === 'retro-tv' ? 'On Air' : tpl === 'creator-vault' ? 'VIP Vault' : ''}
            </span>
          </div>

          <Link
            href="/access"
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              isLight
                ? 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-100'
                : 'border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
            }`}
          >
            My Access
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-8">
        {isVerticalStage ? (
          /* Vertical Reels / Pulse Stage */
          <div className="mx-auto max-w-[460px] space-y-5">
            {playerStage}
            {detailsCard}
            {relatedVideos.length > 0 && (
              <section className="space-y-3 pt-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-purple-300">More Reels</h2>
                <div className="grid grid-cols-2 gap-3">
                  {relatedVideos.map((item) => (
                    <Link
                      key={item.id}
                      href={`/${item.slug}`}
                      className="group relative aspect-[9/14] overflow-hidden rounded-xl border border-white/10 bg-[#141622]"
                    >
                      {item.staticThumbnailUrl && (
                        <img
                          src={item.staticThumbnailUrl}
                          alt={item.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/20" />
                      <span className="absolute top-2 left-2 rounded-full bg-purple-600/90 px-2 py-0.5 text-[10px] font-semibold text-white">
                        {item.accessType === 'PAID' ? formatTzs(item.priceTzs) : 'Free'}
                      </span>
                      <p className="absolute inset-x-2.5 bottom-2.5 line-clamp-2 text-xs font-semibold text-white">
                        {item.title}
                      </p>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : isSplitPlaylist ? (
          /* Studio / Broadcast 2-Column Split Player + Up-Next Queue */
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-5">
              {playerStage}
              {detailsCard}
            </div>

            <aside className="lg:col-span-4 space-y-3">
              <div className={`rounded-2xl border p-4 ${surfaceClass}`}>
                <h2 className="text-xs font-bold uppercase tracking-wider opacity-80 mb-3">
                  {tpl === 'retro-tv' ? 'Channel Queue' : 'Up Next in Studio'}
                </h2>
                {relatedVideos.length === 0 ? (
                  <p className={`text-xs ${mutedText}`}>No more videos in this channel yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {relatedVideos.map((item, idx) => (
                      <Link
                        key={item.id}
                        href={`/${item.slug}`}
                        className="group flex gap-3 rounded-xl p-1.5 hover:bg-white/5 transition-colors"
                      >
                        <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-black">
                          {item.staticThumbnailUrl ? (
                            <img src={item.staticThumbnailUrl} alt={item.title} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center opacity-40">
                              <Play className="h-5 w-5" />
                            </div>
                          )}
                          <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[9px] text-white tabular-nums">
                            {formatDuration(item.durationSeconds)}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-xs font-semibold leading-snug group-hover:opacity-80">
                            {tpl === 'retro-tv' ? `EP ${idx + 1} • ` : ''}
                            {item.title}
                          </p>
                          <p className="mt-1 text-[11px] font-medium opacity-70">
                            {item.accessType === 'PAID' ? formatTzs(item.priceTzs) : 'Free'}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>
        ) : (
          /* Cinema / Editorial Light / Emerald Vault Stage */
          <div className="space-y-6">
            {playerStage}
            {detailsCard}

            {relatedVideos.length > 0 && (
              <section className="pt-2 space-y-3">
                <h2 className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>
                  More from {platform.name}
                </h2>
                <div
                  className={`grid gap-4 ${
                    tpl === 'creator-vault'
                      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                  }`}
                >
                  {relatedVideos.map((item) => (
                    <Link
                      key={item.id}
                      href={`/${item.slug}`}
                      className={`group block overflow-hidden rounded-xl border transition-all ${surfaceClass} hover:opacity-95`}
                    >
                      <div className={`relative w-full overflow-hidden bg-black ${tpl === 'creator-vault' ? 'aspect-[4/5]' : 'aspect-video'}`}>
                        {item.staticThumbnailUrl ? (
                          <img
                            src={item.staticThumbnailUrl}
                            alt={item.title}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center opacity-30">
                            <Play className="h-8 w-8" />
                          </div>
                        )}
                        <span
                          className={`absolute top-2 left-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            item.accessType === 'PAID' ? ctaBtnClass : 'bg-black/75 text-emerald-400'
                          }`}
                        >
                          {item.accessType === 'PAID' ? formatTzs(item.priceTzs) : 'Free'}
                        </span>
                      </div>
                      <div className="p-3 space-y-1">
                        <h3 className={`line-clamp-2 text-xs sm:text-sm font-semibold ${isLight ? 'font-serif text-stone-900' : ''}`}>
                          {item.title}
                        </h3>
                        <p className={`text-[11px] ${mutedText}`}>
                          {item.accessType === 'FREE' ? 'Free' : formatTzs(item.priceTzs)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      <footer className={`border-t py-6 text-center text-xs ${isLight ? 'border-stone-200 text-stone-500' : 'border-white/10 text-zinc-500'}`}>
        <div className="mx-auto max-w-7xl px-4 flex flex-wrap items-center justify-between gap-2">
          <Link href={`/${platform.slug}`} className="hover:underline">
            {platform.name}
          </Link>
          <Link href="/access" className="hover:underline">
            My Access
          </Link>
        </div>
      </footer>

      {showPurchase && (
        <PurchaseModal
          videoId={video.id}
          videoTitle={video.title}
          priceTzs={video.priceTzs}
          templateId={tpl}
          onClose={() => setShowPurchase(false)}
        />
      )}
    </div>
  );
}
