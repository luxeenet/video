'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Play, Eye, Lock } from 'lucide-react';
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
      className="group block overflow-hidden rounded-lg bg-[#12151b] border border-white/[0.06] hover:border-white/20 transition-all"
    >
      {/* Portrait / Tall Card Media matching mobile-first feed */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#181c24]">
        {video.staticThumbnailUrl ? (
          <img
            src={showAnimated ? video.animatedThumbnailUrl! : video.staticThumbnailUrl}
            alt={video.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-zinc-600">
            <Play className="h-10 w-10" />
          </div>
        )}

        {/* Subtle bottom gradient for overlay clarity */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

        {/* Price or Free Badge */}
        {video.accessType === 'PAID' ? (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-blue-600/95 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-sm">
            <Lock className="h-2.5 w-2.5" />
            {formatTzs(video.priceTzs)}
          </span>
        ) : (
          <span className="absolute top-2 left-2 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-medium text-emerald-400 backdrop-blur-sm">
            Free
          </span>
        )}

        {/* Duration Pill */}
        <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-medium text-zinc-100 tabular-nums backdrop-blur-sm">
          {formatDuration(video.durationSeconds)}
        </span>
      </div>

      {/* Compact Card Footer (matching screenshot density) */}
      <div className="p-2.5 space-y-1.5">
        <h3 className="line-clamp-2 text-[13px] font-medium leading-snug text-zinc-100 group-hover:text-blue-400 transition-colors min-h-[2.25rem]">
          {video.title}
        </h3>

        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
          <span className="truncate">{video.category?.name || 'Video'}</span>
          <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
            <Eye className="h-3 w-3 text-zinc-500" />
            {video.viewCount.toLocaleString()}
          </span>
        </div>
      </div>
    </Link>
  );
}
