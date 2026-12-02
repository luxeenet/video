import type { MetadataRoute } from 'next';
import type { PaginatedResponse, VideoSummaryDTO } from '@ppv/shared';
import { apiFetch } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const baseEntries: MetadataRoute.Sitemap = [
    { url: `${appUrl}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${appUrl}/browse`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${appUrl}/categories`, changeFrequency: 'weekly', priority: 0.7 },
  ];

  try {
    const res = await apiFetch<PaginatedResponse<VideoSummaryDTO>>('/api/v1/videos?limit=50', { isServer: true });
    const videoEntries: MetadataRoute.Sitemap = res.data.map((v) => ({
      url: `${appUrl}/watch/${v.slug}`,
      lastModified: v.publishedAt ? new Date(v.publishedAt) : new Date(v.createdAt),
      changeFrequency: 'weekly',
      priority: 0.8,
    }));
    return [...baseEntries, ...videoEntries];
  } catch {
    return baseEntries;
  }
}

