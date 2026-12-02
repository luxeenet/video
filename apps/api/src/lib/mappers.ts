import type { StorageProvider } from '@ppv/storage';
import type { VideoSummaryDTO } from '@ppv/shared';

export interface VideoWithCategory {
  id: string;
  title: string;
  slug: string;
  description: string;
  durationSeconds: number;
  accessType: 'FREE' | 'PAID';
  priceTzs: number;
  currency: string;
  status: 'DRAFT' | 'PROCESSING' | 'READY' | 'PUBLISHED' | 'UNPUBLISHED' | 'FAILED';
  isFeatured: boolean;
  viewCount: number;
  tags: string[];
  staticThumbnailKey: string | null;
  animatedThumbnailKey: string | null;
  previewClipKey: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  category: { id: string; name: string; slug: string } | null;
}

export function mapVideoToSummaryDTO(video: VideoWithCategory, storage: StorageProvider): VideoSummaryDTO {
  return {
    id: video.id,
    title: video.title,
    slug: video.slug,
    description: video.description,
    durationSeconds: video.durationSeconds,
    accessType: video.accessType,
    priceTzs: video.priceTzs,
    currency: 'TZS',
    status: video.status,
    isFeatured: video.isFeatured,
    viewCount: video.viewCount,
    tags: video.tags,
    staticThumbnailUrl: video.staticThumbnailKey ? storage.getPublicUrl(video.staticThumbnailKey) : null,
    animatedThumbnailUrl: video.animatedThumbnailKey ? storage.getPublicUrl(video.animatedThumbnailKey) : null,
    previewClipUrl: video.previewClipKey ? storage.getPublicUrl(video.previewClipKey) : null,
    category: video.category,
    publishedAt: video.publishedAt ? video.publishedAt.toISOString() : null,
    createdAt: video.createdAt.toISOString(),
  };
}

