'use client';

import { useEffect, useState } from 'react';
import { Lock, Play, Loader2, ShieldCheck, Download } from 'lucide-react';
import { formatDuration, formatTzs, type VideoDetailDTO } from '@ppv/shared';
import { PurchaseModal } from '@/components/PurchaseModal';
import { ShareControls } from '@/components/ShareControls';
import { VideoPlayer } from '@/components/VideoPlayer';
import { apiFetch } from '@/lib/api';

export function WatchClient({
  video,
  initialAccessToken,
}: {
  video: VideoDetailDTO;
  initialAccessToken?: string;
}) {
  const [manifestUrl, setManifestUrl] = useState<string | null>(null);
  const [loadingStream, setLoadingStream] = useState(video.hasAccess || Boolean(initialAccessToken));
  const [showPurchase, setShowPurchase] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [thumbAspect, setThumbAspect] = useState('16 / 9');
  const [thumbPortrait, setThumbPortrait] = useState(false);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const res = await apiFetch<{ data: { downloadUrl: string } }>('/api/v1/playback/download-authorize', {
        method: 'POST',
        body: JSON.stringify({
          videoId: video.id,
          ...(initialAccessToken ? { accessToken: initialAccessToken } : {}),
        }),
      });
      window.location.href = res.data.downloadUrl;
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : 'Unable to start download');
    } finally {
      setDownloading(false);
    }
  };

  const authorizePlayback = async () => {
    setLoadingStream(true);
    setStreamError(null);
    try {
      const res = await apiFetch<{ data: { manifestUrl: string } }>('/api/v1/playback/authorize', {
        method: 'POST',
        body: JSON.stringify({
          videoId: video.id,
          ...(initialAccessToken ? { accessToken: initialAccessToken } : {}),
        }),
      });
      setManifestUrl(res.data.manifestUrl);
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : 'Unable to authorize playback');
    } finally {
      setLoadingStream(false);
    }
  };

  useEffect(() => {
    if (video.hasAccess || initialAccessToken) {
      authorizePlayback();
    } else {
      setLoadingStream(false);
    }
  }, [video.id, video.hasAccess, initialAccessToken]);

  const recordView = () => {
    apiFetch(`/api/v1/videos/${video.id}/view`, { method: 'POST' }).catch(() => {});
  };

  return (
    <div className="space-y-5">
      {/* Player or Paywall Gate */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-black flex items-center justify-center">
        {manifestUrl ? (
          <VideoPlayer
            videoId={video.id}
            manifestUrl={manifestUrl}
            posterUrl={video.staticThumbnailUrl}
            onViewRecorded={recordView}
          />
        ) : loadingStream ? (
          <div className="flex aspect-video w-full items-center justify-center bg-[#0e1116] text-white">
            <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
          </div>
        ) : (
          <div
            style={{ aspectRatio: thumbAspect }}
            className={`relative bg-[#0e1116] overflow-hidden ${
              thumbPortrait ? 'h-[72vh] max-w-full w-auto mx-auto' : 'w-full max-h-[82vh]'
            }`}
          >
            {video.staticThumbnailUrl && (
              <img
                src={video.staticThumbnailUrl}
                alt={video.title}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    setThumbAspect(`${img.naturalWidth} / ${img.naturalHeight}`);
                    setThumbPortrait(img.naturalHeight > img.naturalWidth);
                  }
                }}
                className="h-full w-full object-cover opacity-40"
              />
            )}
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-white bg-gradient-to-t from-black/70 via-black/30 to-black/40">
              <div className="max-w-sm rounded-2xl border border-white/15 bg-[#12151b]/90 p-6 backdrop-blur-md shadow-2xl">
                <Lock className="mx-auto h-7 w-7 text-blue-400" />
                <h2 className="mt-3 text-base font-semibold">
                  {video.accessType === 'FREE' ? 'Ready to Watch' : `Lipia ${formatTzs(video.priceTzs)}`}
                </h2>
                <p className="mt-1.5 text-xs text-zinc-400">
                  {streamError || 'Lipia mara moja kutazama video hii.'}
                </p>
                {video.accessType === 'FREE' ? (
                  <button
                    type="button"
                    onClick={authorizePlayback}
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-500 transition-colors"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Watch Free
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowPurchase(true)}
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-500 transition-colors"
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

      {/* Metadata & Actions */}
      <div className="rounded-xl border border-white/[0.08] bg-[#12151b] p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              {video.category && (
                <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 font-medium text-zinc-200">
                  {video.category.name}
                </span>
              )}
              <span>{formatDuration(video.durationSeconds)}</span>
            </div>

            <h1 className="text-lg font-bold text-white sm:text-2xl">{video.title}</h1>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {video.accessType === 'PAID' && !manifestUrl && (
              <button
                type="button"
                onClick={() => setShowPurchase(true)}
                className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-500 transition-colors"
              >
                Lipia • {formatTzs(video.priceTzs)}
              </button>
            )}
            {manifestUrl && (
              <div className="flex items-center gap-2">
                {video.accessType === 'PAID' && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
                    <ShieldCheck className="h-4 w-4" />
                    Unlocked
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloading}
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-60 transition-colors"
                >
                  {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  {downloading ? 'Preparing...' : 'Download'}
                </button>
              </div>
            )}
          </div>
        </div>

        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-zinc-300">{video.description}</p>

        <div className="mt-5 border-t border-white/[0.06] pt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs font-medium text-zinc-500">Share</span>
          <ShareControls title={video.title} slug={video.slug} />
        </div>
      </div>

      {showPurchase && (
        <PurchaseModal
          videoId={video.id}
          videoTitle={video.title}
          priceTzs={video.priceTzs}
          onClose={() => setShowPurchase(false)}
        />
      )}
    </div>
  );
}
