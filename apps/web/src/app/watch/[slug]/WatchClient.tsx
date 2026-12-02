'use client';

import { useEffect, useState } from 'react';
import { Lock, Play, Loader2, ShieldCheck } from 'lucide-react';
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
    <div className="space-y-6">
      {/* Player or Paywall Gate */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-black">
        {manifestUrl ? (
          <VideoPlayer
            videoId={video.id}
            manifestUrl={manifestUrl}
            posterUrl={video.staticThumbnailUrl}
            onViewRecorded={recordView}
          />
        ) : loadingStream ? (
          <div className="flex aspect-video w-full items-center justify-center bg-gray-950 text-white">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
        ) : (
          <div className="relative aspect-video w-full bg-gray-950">
            {video.staticThumbnailUrl && (
              <img
                src={video.staticThumbnailUrl}
                alt={video.title}
                className="h-full w-full object-cover opacity-40"
              />
            )}
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white">
              <div className="max-w-md rounded-xl border border-white/15 bg-gray-900/85 p-6 backdrop-blur-sm">
                <Lock className="mx-auto h-7 w-7 text-blue-400" />
                <h2 className="mt-3 text-lg font-semibold">
                  {video.accessType === 'FREE' ? 'Ready to Watch' : `Unlock for ${formatTzs(video.priceTzs)}`}
                </h2>
                <p className="mt-1.5 text-xs text-gray-300">
                  {streamError
                    ? streamError
                    : 'One-time Pay-Per-View access. No account or subscription required.'}
                </p>
                {video.accessType === 'FREE' ? (
                  <button
                    type="button"
                    onClick={authorizePlayback}
                    className="mt-4 inline-flex items-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Watch Free Now
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowPurchase(true)}
                    className="mt-4 inline-flex items-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    <Lock className="h-4 w-4" />
                    Buy & Watch • {formatTzs(video.priceTzs)}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Metadata & Actions */}
      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
              {video.category && (
                <span className="rounded bg-gray-100 px-2 py-0.5 font-medium text-gray-700">
                  {video.category.name}
                </span>
              )}
              <span>{formatDuration(video.durationSeconds)}</span>
              <span>•</span>
              <span>{video.viewCount.toLocaleString()} views</span>
              {video.publishedAt && (
                <>
                  <span>•</span>
                  <span>Published {new Date(video.publishedAt).toLocaleDateString()}</span>
                </>
              )}
            </div>

            <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">{video.title}</h1>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {video.accessType === 'PAID' && !manifestUrl && (
              <button
                type="button"
                onClick={() => setShowPurchase(true)}
                className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Buy & Watch • {formatTzs(video.priceTzs)}
              </button>
            )}
            {manifestUrl && video.accessType === 'PAID' && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
                <ShieldCheck className="h-4 w-4" />
                Unlocked
              </span>
            )}
          </div>
        </div>

        <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-gray-600">{video.description}</p>

        {video.tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {video.tags.map((tag) => (
              <span key={tag} className="rounded border border-gray-200 bg-gray-50 px-2 py-0.5 text-xs text-gray-600">
                #{tag}
              </span>
            ))}
          </div>
        )}

        <div className="mt-6 border-t border-gray-100 pt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs font-medium text-gray-500">Share this video</span>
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

