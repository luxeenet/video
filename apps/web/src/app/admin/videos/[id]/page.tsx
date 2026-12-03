'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Loader2, Save, RefreshCw, ExternalLink, CheckCircle2, AlertCircle } from 'lucide-react';
import { AdminShell } from '../../AdminShell';
import { MediaDropzone } from '../../components/MediaDropzone';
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
  const [uploadingThumb, setUploadingThumb] = useState<'static' | 'animated' | null>(null);
  const [staticFile, setStaticFile] = useState<File | null>(null);
  const [animatedFile, setAnimatedFile] = useState<File | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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

  // Live poll while processing so admin sees automatic transition to PUBLISHED
  useEffect(() => {
    if (!video || video.status !== 'PROCESSING') return;
    const timer = setInterval(() => {
      load();
    }, 3000);
    return () => clearInterval(timer);
  }, [video?.status, id]);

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
      setMessage({ type: 'ok', text: 'Changes saved.' });
      load();
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleReprocess = async () => {
    setMessage(null);
    try {
      await apiFetch(`/api/v1/admin/videos/${id}/reprocess`, { method: 'POST' });
      setMessage({ type: 'ok', text: 'Video re-queued for FFmpeg HLS processing (will auto-publish).' });
      load();
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Reprocess failed' });
    }
  };

  const handleThumbPick = async (kind: 'static' | 'animated', file: File | null) => {
    if (kind === 'static') setStaticFile(file);
    else setAnimatedFile(file);
    if (!file) return;

    setUploadingThumb(kind);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`/api/v1/admin/videos/${id}/thumbnails?kind=${kind}`, {
        method: 'POST',
        body: fd,
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Thumbnail upload failed');
      setMessage({ type: 'ok', text: `${kind === 'static' ? 'Static' : 'Animated'} thumbnail updated.` });
      if (kind === 'static') setStaticFile(null);
      else setAnimatedFile(null);
      load();
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Thumbnail upload failed' });
    } finally {
      setUploadingThumb(null);
    }
  };

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Edit Video</h1>
          <p className="mt-0.5 text-xs text-gray-500">Manage metadata, pricing, and visual thumbnails.</p>
        </div>
        {video?.status === 'PUBLISHED' && (
          <Link
            href={`/watch/${video.slug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            View Live Page <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {!video ? (
        <div className="mt-6 flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading...
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleSave} className="lg:col-span-7 space-y-4 rounded-xl border border-gray-200 bg-white p-6">
            <div>
              <label className="block text-xs font-semibold text-gray-800">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-800">URL Slug</label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-800">Description</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-gray-300 p-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-gray-800">Access</label>
                <select
                  value={accessType}
                  onChange={(e) => setAccessType(e.target.value as 'FREE' | 'PAID')}
                  className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 px-2 text-sm bg-white"
                >
                  <option value="PAID">Paid</option>
                  <option value="FREE">Free</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-800">Price (TZS)</label>
                <input
                  type="number"
                  min={0}
                  disabled={accessType === 'FREE'}
                  value={accessType === 'FREE' ? '0' : priceTzs}
                  onChange={(e) => setPriceTzs(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 px-3 text-sm disabled:bg-gray-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-800">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 px-2 text-sm bg-white"
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="PROCESSING">PROCESSING</option>
                  <option value="READY">READY</option>
                  <option value="PUBLISHED">PUBLISHED</option>
                  <option value="UNPUBLISHED">UNPUBLISHED</option>
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600"
              />
              Featured on Homepage
            </label>

            {message && (
              <div
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                  message.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {message.type === 'ok' ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
                {message.text}
              </div>
            )}

            <div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Changes
              </button>
            </div>
          </form>

          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-gray-900">Processing & Stream Status</h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    video.status === 'PUBLISHED'
                      ? 'bg-emerald-50 text-emerald-700'
                      : video.status === 'PROCESSING'
                        ? 'bg-blue-50 text-blue-700'
                        : video.status === 'FAILED'
                          ? 'bg-red-50 text-red-700'
                          : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {video.status === 'PROCESSING' && <Loader2 className="h-3 w-3 animate-spin" />}
                  {video.status}
                </span>
              </div>

              <div className="rounded-lg bg-gray-50 p-3 space-y-1 text-gray-600">
                <p>
                  HLS Stream: <strong className="text-gray-900">{video.hasHls ? 'Ready' : 'Pending'}</strong>
                </p>
                <p>
                  Adaptive Qualities:{' '}
                  <strong className="text-gray-900">
                    {video.variants.map((v) => v.resolution).join(', ') || 'Processing...'}
                  </strong>
                </p>
              </div>

              {video.processingError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-red-700">
                  {video.processingError}
                </div>
              )}

              {!video.hasHls && (
                <button
                  type="button"
                  onClick={handleReprocess}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reprocess Video
                </button>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-gray-900">Thumbnails & Hover Previews</h2>
                {uploadingThumb && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-blue-600">
                    <Loader2 className="h-3 w-3 animate-spin" /> Optimizing...
                  </span>
                )}
              </div>

              <MediaDropzone
                label="Static Thumbnail"
                hint="JPG, PNG, or WebP"
                accept="image/jpeg,image/png,image/webp"
                kind="image"
                file={staticFile}
                existingUrl={video.staticThumbnailUrl}
                onChange={(f) => handleThumbPick('static', f)}
              />

              <MediaDropzone
                label="Animated Thumbnail (Hover Preview)"
                hint="GIF, animated WebP, or short MP4/WebM"
                accept="image/gif,image/webp,video/mp4,video/webm"
                kind="animated"
                file={animatedFile}
                existingUrl={video.animatedThumbnailUrl}
                onChange={(f) => handleThumbPick('animated', f)}
              />
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
