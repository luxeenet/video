'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Trash2, ExternalLink, Star } from 'lucide-react';
import { formatDuration, formatTzs, type VideoSummaryDTO } from '@ppv/shared';
import { AdminShell } from '../AdminShell';
import { apiFetch } from '@/lib/api';

interface AdminVideoItem extends VideoSummaryDTO {
  hasHls: boolean;
  variants: string[];
  processingError: string | null;
}

export default function AdminVideosPage() {
  const [videos, setVideos] = useState<AdminVideoItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    apiFetch<{ data: AdminVideoItem[] }>('/api/v1/admin/videos?limit=50')
      .then((res) => setVideos(res.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const togglePublish = async (video: AdminVideoItem) => {
    const nextStatus = video.status === 'PUBLISHED' ? 'UNPUBLISHED' : 'PUBLISHED';
    try {
      await apiFetch(`/api/v1/admin/videos/${video.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const toggleFeatured = async (video: AdminVideoItem) => {
    try {
      await apiFetch(`/api/v1/admin/videos/${video.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isFeatured: !video.isFeatured }),
      });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete or unpublish this video?')) return;
    try {
      await apiFetch(`/api/v1/admin/videos/${id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Videos</h1>
          <p className="mt-1 text-xs text-gray-500">Manage uploaded videos, pricing, and publishing status.</p>
        </div>
        <Link
          href="/admin/videos/upload"
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Upload Video
        </Link>
      </div>

      <div className="mt-6 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Access</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Duration</th>
              <th className="px-4 py-3 font-medium">Views</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                  Loading videos...
                </td>
              </tr>
            ) : videos.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                  No videos yet.
                </td>
              </tr>
            ) : (
              videos.map((v) => (
                <tr key={v.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <Link href={`/admin/videos/${v.id}`} className="font-semibold text-gray-900 hover:text-blue-600">
                        {v.title}
                      </Link>
                      {v.isFeatured && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 border border-amber-200">
                          Featured
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-gray-400">/{v.slug}</div>
                  </td>
                  <td className="px-4 py-3">
                    {v.accessType === 'FREE' ? (
                      <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-700">Free</span>
                    ) : (
                      <span className="font-medium text-gray-900">{formatTzs(v.priceTzs)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-gray-100 px-2 py-0.5 font-medium text-gray-700">{v.status}</span>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-gray-600">{formatDuration(v.durationSeconds)}</td>
                  <td className="px-4 py-3 tabular-nums text-gray-600">{v.viewCount}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => toggleFeatured(v)}
                      title={v.isFeatured ? 'Unfeature video' : 'Feature video (pin to top)'}
                      className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
                        v.isFeatured
                          ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                          : 'border-gray-200 text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      <Star className={`h-3 w-3 ${v.isFeatured ? 'fill-amber-500 text-amber-500' : ''}`} />
                      {v.isFeatured ? 'Featured' : 'Feature'}
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePublish(v)}
                      className="rounded border border-gray-200 px-2.5 py-1 text-[11px] font-medium hover:bg-gray-100"
                    >
                      {v.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                    </button>
                    {v.status === 'PUBLISHED' && (
                      <Link
                        href={`/${v.slug}`}
                        target="_blank"
                        className="inline-flex items-center rounded border border-gray-200 p-1 text-gray-500 hover:text-gray-900"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(v.id)}
                      className="inline-flex items-center rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

