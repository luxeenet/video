'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, Loader2, Sparkles } from 'lucide-react';
import { AdminShell } from '../../AdminShell';
import { MediaDropzone } from '../../components/MediaDropzone';
import { apiFetch } from '@/lib/api';

interface Category {
  id: string;
  name: string;
}

export default function AdminVideoUploadPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accessType, setAccessType] = useState<'FREE' | 'PAID'>('PAID');
  const [priceTzs, setPriceTzs] = useState('5000');
  const [tags, setTags] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [staticThumb, setStaticThumb] = useState<File | null>(null);
  const [animatedThumb, setAnimatedThumb] = useState<File | null>(null);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ data: Category[] }>('/api/v1/admin/categories')
      .then((res) => setCategories(res.data))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoFile) {
      setError('Please select a video file to upload.');
      return;
    }

    setUploading(true);
    setError(null);
    setProgress(0);

    try {
      setStage('Creating video record...');
      const createRes = await apiFetch<{ data: { id: string } }>('/api/v1/admin/videos', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          categoryId: categoryId || null,
          accessType,
          priceTzs: accessType === 'FREE' ? 0 : Math.max(0, parseInt(priceTzs || '0', 10)),
          tags: tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          isFeatured,
        }),
      });

      const videoId = createRes.data.id;

      if (staticThumb) {
        setStage('Uploading & optimizing static thumbnail...');
        const fd = new FormData();
        fd.append('file', staticThumb);
        await fetch(`/api/v1/admin/videos/${videoId}/thumbnails?kind=static`, {
          method: 'POST',
          body: fd,
          credentials: 'include',
        });
      }

      if (animatedThumb) {
        setStage('Uploading & optimizing animated preview...');
        const fd = new FormData();
        fd.append('file', animatedThumb);
        await fetch(`/api/v1/admin/videos/${videoId}/thumbnails?kind=animated`, {
          method: 'POST',
          body: fd,
          credentials: 'include',
        });
      }

      setStage('Initiating secure video upload...');
      const initRes = await apiFetch<{
        data: { uploadId: string; mode: 'chunked' | 's3-presigned'; presignedUrl: string | null };
      }>('/api/v1/admin/uploads/initiate', {
        method: 'POST',
        body: JSON.stringify({
          videoId,
          filename: videoFile.name,
          mimeType: videoFile.type || 'video/mp4',
          totalBytes: videoFile.size,
        }),
      });

      if (initRes.data.mode === 's3-presigned' && initRes.data.presignedUrl) {
        setStage('Uploading directly to private object storage...');
        const putRes = await fetch(initRes.data.presignedUrl, {
          method: 'PUT',
          headers: { 'Content-Type': videoFile.type || 'video/mp4' },
          body: videoFile,
        });
        if (!putRes.ok) throw new Error('Direct storage upload failed');
        setProgress(100);
      } else {
        setStage('Uploading video chunks...');
        const chunkSize = 5 * 1024 * 1024;
        let offset = 0;
        while (offset < videoFile.size) {
          const slice = videoFile.slice(offset, offset + chunkSize);
          const chunkRes = await fetch(`/api/v1/admin/uploads/${initRes.data.uploadId}/chunk`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: slice,
            credentials: 'include',
          });
          if (!chunkRes.ok) throw new Error('Chunk upload failed');
          offset += slice.size;
          setProgress(Math.round((offset / videoFile.size) * 100));
        }
      }

      setStage('Queued for FFmpeg HLS transcoding (auto-publishes when ready)...');
      await apiFetch(`/api/v1/admin/uploads/${initRes.data.uploadId}/complete`, { method: 'POST' });

      router.push(`/admin/videos/${videoId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
      setUploading(false);
    }
  };

  return (
    <AdminShell>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Upload New Video</h1>
          <p className="mt-1 text-xs text-gray-500">
            Videos are transcoded into adaptive HLS streams and automatically published when ready.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
          <Sparkles className="h-3.5 w-3.5" />
          Auto-Publish Enabled
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Metadata & Pricing */}
        <div className="lg:col-span-7 space-y-5 rounded-xl border border-gray-200 bg-white p-6">
          <div>
            <label className="block text-xs font-semibold text-gray-800">
              Video Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter a clear, compelling title"
              className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-800">
              Description <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what viewers will watch..."
              className="mt-1.5 w-full rounded-lg border border-gray-300 p-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-gray-800">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 px-3 text-sm bg-white focus:border-blue-600 focus:outline-none"
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-800">Tags (comma separated)</label>
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="cinema, documentary, live"
                className="mt-1.5 h-10 w-full rounded-lg border border-gray-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3">
            <label className="block text-xs font-semibold text-gray-800">Access & Pricing</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAccessType('PAID')}
                className={`rounded-lg border p-3 text-left transition-all ${
                  accessType === 'PAID'
                    ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <p className="text-xs font-semibold text-gray-900">Paid (Pay-Per-View)</p>
                <p className="mt-0.5 text-[11px] text-gray-500">Viewer pays TZS to unlock & download</p>
              </button>
              <button
                type="button"
                onClick={() => setAccessType('FREE')}
                className={`rounded-lg border p-3 text-left transition-all ${
                  accessType === 'FREE'
                    ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <p className="text-xs font-semibold text-gray-900">Free Video</p>
                <p className="mt-0.5 text-[11px] text-gray-500">Anyone can watch immediately</p>
              </button>
            </div>

            {accessType === 'PAID' && (
              <div>
                <label className="block text-xs font-medium text-gray-700">Price (TZS)</label>
                <input
                  type="number"
                  min={100}
                  step={100}
                  required
                  value={priceTzs}
                  onChange={(e) => setPriceTzs(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm font-semibold focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-blue-600"
            />
            Feature this video
          </label>
        </div>

        {/* Right: Visual Media Pickers */}
        <div className="lg:col-span-5 space-y-5 rounded-xl border border-gray-200 bg-white p-6">
          <MediaDropzone
            label="Source Video File"
            hint="MP4, MOV, MKV, or WebM (up to 5 GB)"
            accept="video/*"
            kind="video"
            file={videoFile}
            onChange={setVideoFile}
            required
          />

          <MediaDropzone
            label="Static Thumbnail"
            hint="JPG, PNG, or WebP (auto-extracted if skipped)"
            accept="image/jpeg,image/png,image/webp"
            kind="image"
            file={staticThumb}
            onChange={setStaticThumb}
          />

          <MediaDropzone
            label="Animated Thumbnail (Hover Preview)"
            hint="GIF, animated WebP, or short MP4/WebM clip"
            accept="image/gif,image/webp,video/mp4,video/webm"
            kind="animated"
            file={animatedThumb}
            onChange={setAnimatedThumb}
          />

          {uploading && (
            <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3.5">
              <div className="flex items-center justify-between text-xs font-medium text-blue-900">
                <span>{stage}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-blue-200">
                <div className="h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
          )}

          <button
            type="submit"
            disabled={uploading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {uploading ? 'Uploading & Processing...' : 'Upload & Auto-Publish'}
          </button>
        </div>
      </form>
    </AdminShell>
  );
}
