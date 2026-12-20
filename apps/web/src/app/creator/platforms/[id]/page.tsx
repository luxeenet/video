'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Upload, Wallet, ExternalLink, Star, Trash2, Plus, Loader2 } from 'lucide-react';
import { formatTzs, type PlatformTemplateId, type VideoSummaryDTO } from '@ppv/shared';
import { CreatorShell } from '../../CreatorShell';
import { apiFetch } from '@/lib/api';
import { TEMPLATE_CATALOG } from '@/lib/templates';

interface PlatformDetail {
  platform: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    templateId: PlatformTemplateId;
  };
  metrics: {
    totalVideos: number;
    publishedVideos: number;
    totalViews: number;
    grossRevenueTzs: number;
    availableBalanceTzs: number;
    commissionPercent: number;
  };
}

interface CreatorVideo extends VideoSummaryDTO {
  hasHls: boolean;
}

interface Category {
  id: string;
  name: string;
  slug: string;
}

export default function CreatorPlatformAdminPage() {
  const { id } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<PlatformDetail | null>(null);
  const [videos, setVideos] = useState<CreatorVideo[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCatName, setNewCatName] = useState('');
  const [templateId, setTemplateId] = useState<PlatformTemplateId>('cinema-dark');
  const [savingTpl, setSavingTpl] = useState(false);

  const loadAll = () => {
    apiFetch<{ data: PlatformDetail }>(`/api/v1/creator/platforms/${id}`).then((res) => {
      setDetail(res.data);
      setTemplateId(res.data.platform.templateId);
    });
    apiFetch<{ data: CreatorVideo[] }>(`/api/v1/creator/platforms/${id}/videos?limit=50`).then((res) =>
      setVideos(res.data)
    );
    apiFetch<{ data: Category[] }>(`/api/v1/creator/platforms/${id}/categories`).then((res) =>
      setCategories(res.data)
    );
  };

  useEffect(() => {
    loadAll();
  }, [id]);

  const toggleFeatured = async (v: CreatorVideo) => {
    await apiFetch(`/api/v1/creator/platforms/${id}/videos/${v.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isFeatured: !v.isFeatured }),
    });
    loadAll();
  };

  const togglePublish = async (v: CreatorVideo) => {
    const nextStatus = v.status === 'PUBLISHED' ? 'UNPUBLISHED' : 'PUBLISHED';
    await apiFetch(`/api/v1/creator/platforms/${id}/videos/${v.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    }).catch((err) => alert(err instanceof Error ? err.message : 'Failed'));
    loadAll();
  };

  const handleDelete = async (videoId: string) => {
    if (!confirm('Delete or unpublish this video?')) return;
    await apiFetch(`/api/v1/creator/platforms/${id}/videos/${videoId}`, { method: 'DELETE' });
    loadAll();
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await apiFetch(`/api/v1/creator/platforms/${id}/categories`, {
      method: 'POST',
      body: JSON.stringify({ name: newCatName.trim() }),
    });
    setNewCatName('');
    loadAll();
  };

  const handleSaveTemplate = async (nextTpl: PlatformTemplateId) => {
    setTemplateId(nextTpl);
    setSavingTpl(true);
    await apiFetch(`/api/v1/creator/platforms/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ templateId: nextTpl }),
    }).finally(() => setSavingTpl(false));
  };

  if (!detail) {
    return (
      <CreatorShell>
        <div className="flex items-center gap-2 text-sm text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading platform...
        </div>
      </CreatorShell>
    );
  }

  return (
    <CreatorShell>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">{detail.platform.name}</h1>
          <Link
            href={`/${detail.platform.slug}`}
            target="_blank"
            className="mt-0.5 inline-flex items-center gap-1 text-xs text-blue-400 hover:underline font-mono"
          >
            /{detail.platform.slug} <ExternalLink className="h-3 w-3" />
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/creator/platforms/${id}/payouts`}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#181c24] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-[#222733]"
          >
            <Wallet className="h-3.5 w-3.5 text-emerald-400" />
            Cash Out ({formatTzs(detail.metrics.availableBalanceTzs)})
          </Link>
          <Link
            href={`/creator/platforms/${id}/upload`}
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Video
          </Link>
        </div>
      </div>

      {/* Metrics */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#12151b] p-4">
          <p className="text-[11px] text-zinc-400">Available Balance</p>
          <p className="mt-1 text-lg font-bold text-emerald-400">{formatTzs(detail.metrics.availableBalanceTzs)}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#12151b] p-4">
          <p className="text-[11px] text-zinc-400">Gross Sales</p>
          <p className="mt-1 text-lg font-bold text-white">{formatTzs(detail.metrics.grossRevenueTzs)}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#12151b] p-4">
          <p className="text-[11px] text-zinc-400">Published / Total Videos</p>
          <p className="mt-1 text-lg font-bold text-white">
            {detail.metrics.publishedVideos} / {detail.metrics.totalVideos}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#12151b] p-4">
          <p className="text-[11px] text-zinc-400">Total Views</p>
          <p className="mt-1 text-lg font-bold text-white">{detail.metrics.totalViews.toLocaleString()}</p>
        </div>
      </div>

      {/* Videos Table */}
      <div className="mt-8 rounded-2xl border border-white/10 bg-[#12151b] overflow-hidden">
        <div className="border-b border-white/[0.08] px-5 py-3.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Platform Videos</h2>
          <span className="text-xs text-zinc-400">{videos.length} items</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/[0.08] bg-[#181c24] text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Price</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {videos.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-zinc-500">
                    No videos uploaded to this platform yet.
                  </td>
                </tr>
              ) : (
                videos.map((v) => (
                  <tr key={v.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-medium text-white">
                        {v.title}
                        {v.isFeatured && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                            Featured
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500">/{v.slug}</div>
                    </td>
                    <td className="px-4 py-3 text-zinc-200">
                      {v.accessType === 'FREE' ? 'Free' : formatTzs(v.priceTzs)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[11px] text-zinc-300">{v.status}</span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => toggleFeatured(v)}
                        className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                          v.isFeatured
                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                            : 'border-white/10 text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Star className={`h-3 w-3 ${v.isFeatured ? 'fill-amber-400 text-amber-400' : ''}`} />
                        {v.isFeatured ? 'Featured' : 'Feature'}
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePublish(v)}
                        className="rounded border border-white/10 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/10"
                      >
                        {v.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(v.id)}
                        className="inline-flex items-center rounded border border-red-500/30 p-1 text-red-400 hover:bg-red-500/10"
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
      </div>

      {/* Categories & Template */}
      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#12151b] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">Platform Categories</h2>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name"
              className="h-9 flex-1 rounded-lg border border-white/10 bg-[#181c24] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <span key={c.id} className="rounded-full border border-white/10 bg-[#181c24] px-3 py-1 text-xs text-zinc-300">
                {c.name}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#12151b] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Storefront Template</h2>
            {savingTpl && <span className="text-[11px] text-blue-400">Saving...</span>}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {TEMPLATE_CATALOG.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleSaveTemplate(tpl.id)}
                className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  templateId === tpl.id
                    ? 'border-blue-500 bg-blue-500/15 text-blue-300'
                    : 'border-white/10 bg-[#181c24] text-zinc-400 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <span className={`h-2 w-2 rounded-full ${tpl.accentDot}`} />
                  {tpl.name}
                </div>
                <p className="mt-0.5 text-[10px] opacity-70 truncate">{tpl.badge}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </CreatorShell>
  );
}

