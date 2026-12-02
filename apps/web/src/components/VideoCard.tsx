'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Play } from 'lucide-react';
import { formatDuration, formatTzs, type VideoSummaryDTO } from '@ppv/shared';

export function VideoCard({ video }: { video: VideoSummaryDTO }) {
  const [hovered, setHovered] = useState(false);

  const canAnimate =
    typeof window !== 'undefined' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const showAnimated = hovered && canAnimate && Boolean(video.animatedThumbnailUrl);

  return (
    <Link
      href={`/watch/${video.slug}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="group block rounded-lg border border-gray-200 bg-white overflow-hidden transition-colors hover:border-gray-300"
    >
      <div className="relative aspect-video w-full bg-gray-100 overflow-hidden">
        {video.staticThumbnailUrl ? (
          <img
            src={showAnimated ? video.animatedThumbnailUrl! : video.staticThumbnailUrl}
            alt={video.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-gray-400">
            <Play className="h-8 w-8" />
          </div>
        )}

        <span className="absolute bottom-2 right-2 rounded bg-gray-900/80 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">
          {formatDuration(video.durationSeconds)}
        </span>

        <span
          className={`absolute top-2 left-2 rounded px-2 py-0.5 text-[11px] font-medium ${
            video.accessType === 'FREE'
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : 'bg-white/95 text-gray-900 border border-gray-200'
          }`}
        >
          {video.accessType === 'FREE' ? 'Free' : formatTzs(video.priceTzs)}
        </span>
      </div>

      <div className="p-3">
        <h3 className="line-clamp-1 text-sm font-semibold text-gray-900 group-hover:text-blue-600 transition-colors">
          {video.title}
        </h3>
        <div className="mt-1 flex items-center justify-between text-xs text-gray-500">
          <span>{video.category?.name || 'Uncategorized'}</span>
          <span className="font-medium text-gray-700">
            {video.accessType === 'FREE' ? 'Watch Free' : 'Pay-Per-View'}
          </span>
        </div>
      </div>
    </Link>
  );
}

