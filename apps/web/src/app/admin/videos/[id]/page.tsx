'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Loader2, Save } from 'lucide-react';
import { AdminShell } from '../../AdminShell';
import { apiFetch } from '@/lib/api';

interface VideoDetail {
  id: string;
  title: string;
  slug: string;
  description: string;
  accessType: 'FREE' | 'PAID';
  priceTzs: number;
  status: string;
  isFeatured: boolean;
  hasHls: boolean;
  processingError: string | null;
  staticThumbnailUrl: string | null;
  animatedThumbnailUrl: string | null;
  variants: Array<{ resolution: string }>;
}

export default function AdminVideoDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [video, setVideo] = useState<VideoDetail | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [accessType, setAccessType] = useState<'FREE' | 'PAID'>('PAID');
  const [priceTzs, setPriceTzs] = useState('0');
  const [status, setStatus] = useState('DRAFT');
  const [isFeatured, setIsFeatured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = () => {
    apiFetch<{ data: VideoDetail }>(`/api/v1/admin/videos/${id}`).then((res) => {
      const v = res.data;
      setVideo(v);
      setTitle(v.title);
      setSlug(v.slug);
      setDescription(v.description);
      setAccessType(v.accessType);
      setPriceTzs(String(v.priceTzs));
      setStatus(v.status);
      setIsFeatured(v.isFeatured);
    });
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await apiFetch(`/api/v1/admin/videos/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title,
          slug,
          description,
          accessType,
          priceTzs: accessType === 'FREE' ? 0 : parseInt(priceTzs || '0', 10),
          status,
          isFeatured,
        }),
      });
      setMessage('Changes saved.');
      load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleReprocess = async () => {
    setMessage(null);
    try {
      await apiFetch(`/api/v1/admin/videos/${id}/reprocess`, { method: 'POST' });
      setMessage('Video re-queued for FFmpeg HLS processing.');
      load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Reprocess failed');
    }
  };

  const uploadThumb = async (kind: 'static' | 'animated', file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    await fetch(`/api/v1/admin/videos/${id}/thumbnails?kind=${kind}`, {
      method: 'POST',
      body: fd,
      credentials: 'include',
    });
    load();
  };

  return (
    <AdminShell>
      <h1 className="text-xl font-bold text-gray-900">Edit Video</h1>

      {!video ? (
        <div className="mt-6 text-sm text-gray-500">Loading...</div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form onSubmit={handleSave} className="lg:col-span-2 space-y-4 rounded-lg border border-gray-200 bg-white p-6">
            <div>
              <label className="block text-xs font-medium text-gray-700">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700">URL Slug</label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-gray-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700">Description</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-300 p-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-gray-700">Access</label>
                <select
                  value={accessType}
                  onChange={(e) => setAccessType(e.target.value as 'FREE' | 'PAID')}
                  className="mt-1 h-10 w-full rounded-md border border-gray-300 px-2 text-sm"
                >
                  <option value="PAID">Paid</option>
                  <option value="FREE">Free</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700">Price (TZS)</label>
                <input
                  type="number"
                  min={0}
                  disabled={accessType === 'FREE'}
                  value={accessType === 'FREE' ? '0' : priceTzs}
                  onChange={(e) => setPriceTzs(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-gray-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-gray-300 px-2 text-sm"
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="PROCESSING">PROCESSING</option>
                  <option value="READY">READY</option>
                  <option value="PUBLISHED">PUBLISHED</option>
                  <option value="UNPUBLISHED">UNPUBLISHED</option>
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600"
              />
              Featured on Homepage
            </label>

            {message && <p className="text-xs font-medium text-blue-700">{message}</p>}

            <div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Changes
              </button>
            </div>
          </form>

          <div className="space-y-4">
            <div className="rounded-lg border border-gray-200 bg-white p-5 space-y-2 text-xs">
              <h2 className="font-semibold text-gray-900">Processing Status</h2>
              <p>HLS Ready: {video.hasHls ? 'Yes' : 'No'}</p>
              <p>Variants: {video.variants.map((v) => v.resolution).join(', ') || 'None yet'}</p>
              {video.processingError && <p className="text-red-600">{video.processingError}</p>}
              {!video.hasHls && (
                <button
                  type="button"
                  onClick={handleReprocess}
                  className="mt-2 rounded border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                >
                  Reprocess Video
                </button>
              )}
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-5 space-y-3 text-xs">
              <h2 className="font-semibold text-gray-900">Thumbnails</h2>
              {video.staticThumbnailUrl && (
                <img src={video.staticThumbnailUrl} alt="Static thumbnail" className="w-full rounded border" />
              )}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => e.target.files?.[0] && uploadThumb('static', e.target.files[0])}
                className="block w-full text-xs"
              />
              <p className="pt-2 font-medium text-gray-700">Animated Preview</p>
              <input
                type="file"
                accept="image/gif,image/webp,video/mp4"
                onChange={(e) => e.target.files?.[0] && uploadThumb('animated', e.target.files[0])}
                className="block w-full text-xs"
              />
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}

