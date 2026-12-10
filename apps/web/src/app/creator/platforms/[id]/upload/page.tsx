'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Upload, Loader2 } from 'lucide-react';
import { CreatorShell } from '../../../CreatorShell';
import { MediaDropzone } from '../../../../admin/components/MediaDropzone';
import { apiFetch } from '@/lib/api';

interface Category {
  id: string;
  name: string;
}

export default function CreatorPlatformUploadPage() {
  const { id: platformId } = useParams<{ id: string }>();
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accessType, setAccessType] = useState<'FREE' | 'PAID'>('PAID');
  const [priceTzs, setPriceTzs] = useState('2000');
  const [isFeatured, setIsFeatured] = useState(false);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [staticThumb, setStaticThumb] = useState<File | null>(null);
  const [animatedThumb, setAnimatedThumb] = useState<File | null>(null);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ data: Category[] }>(`/api/v1/creator/platforms/${platformId}/categories`)
      .then((res) => setCategories(res.data))
      .catch(() => {});
  }, [platformId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoFile) {
      setError('Please select a video file.');
      return;
    }

    setUploading(true);
    setError(null);
    setProgress(0);

    try {
      setStage('Creating video...');
      const createRes = await apiFetch<{ data: { id: string } }>(
        `/api/v1/creator/platforms/${platformId}/videos`,
        {
          method: 'POST',
          body: JSON.stringify({
            title,
            description,
            categoryId: categoryId || null,
            accessType,
            priceTzs: accessType === 'FREE' ? 0 : Math.max(0, parseInt(priceTzs || '0', 10)),
            isFeatured,
          }),
        }
      );

      const videoId = createRes.data.id;

      if (staticThumb) {
        setStage('Optimizing static thumbnail...');
        const fd = new FormData();
        fd.append('file', staticThumb);
        await fetch(`/api/v1/creator/platforms/${platformId}/videos/${videoId}/thumbnails?kind=static`, {
          method: 'POST',
          body: fd,
          credentials: 'include',
        });
      }

      if (animatedThumb) {
        setStage('Optimizing animated thumbnail...');
        const fd = new FormData();
        fd.append('file', animatedThumb);
        await fetch(`/api/v1/creator/platforms/${platformId}/videos/${videoId}/thumbnails?kind=animated`, {
          method: 'POST',
          body: fd,
          credentials: 'include',
        });
      }

      setStage('Initiating upload...');
      const initRes = await apiFetch<{
        data: { uploadId: string; mode: 'chunked' | 's3-presigned'; presignedUrl: string | null };
      }>(`/api/v1/creator/platforms/${platformId}/uploads/initiate`, {
        method: 'POST',
        body: JSON.stringify({
          videoId,
          filename: videoFile.name,
          mimeType: videoFile.type || 'video/mp4',
          totalBytes: videoFile.size,
        }),
      });

      if (initRes.data.mode === 's3-presigned' && initRes.data.presignedUrl) {
        setStage('Uploading to cloud storage...');
        const putRes = await fetch(initRes.data.presignedUrl, {
          method: 'PUT',
          headers: { 'Content-Type': videoFile.type || 'video/mp4' },
          body: videoFile,
        });
        if (!putRes.ok) throw new Error('Storage upload failed');
        setProgress(100);
      } else {
        setStage('Uploading video chunks...');
        const chunkSize = 5 * 1024 * 1024;
        let offset = 0;
        while (offset < videoFile.size) {
          const slice = videoFile.slice(offset, offset + chunkSize);
          const chunkRes = await fetch(`/api/v1/creator/uploads/${initRes.data.uploadId}/chunk`, {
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

      setStage('Queued for processing (auto-publishes when ready)...');
      await apiFetch(`/api/v1/creator/uploads/${initRes.data.uploadId}/complete`, { method: 'POST' });

      router.push(`/creator/platforms/${platformId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
      setUploading(false);
    }
  };

  return (
    <CreatorShell>
      <h1 className="text-xl font-bold text-white">Upload Video to Platform</h1>
      <p className="mt-1 text-xs text-zinc-400">
        Your video will be processed and published automatically to your storefront.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4 rounded-2xl border border-white/10 bg-[#12151b] p-6">
          <div>
            <label className="block text-xs font-medium text-zinc-300">Video Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#181c24] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">Description *</label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#181c24] p-3 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#181c24] px-2 text-sm text-white"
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
              <label className="block text-xs font-medium text-zinc-300">Access</label>
              <select
                value={accessType}
                onChange={(e) => setAccessType(e.target.value as 'FREE' | 'PAID')}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#181c24] px-2 text-sm text-white"
              >
                <option value="PAID">Paid (TZS)</option>
                <option value="FREE">Free</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300">Price (TZS)</label>
              <input
                type="number"
                min={0}
                step={100}
                disabled={accessType === 'FREE'}
                value={accessType === 'FREE' ? '0' : priceTzs}
                onChange={(e) => setPriceTzs(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#181c24] px-3 text-sm text-white disabled:opacity-40"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="h-4 w-4 rounded border-white/20"
            />
            Feature this video (pin to top)
          </label>
        </div>

        <div className="lg:col-span-5 space-y-4 rounded-2xl border border-gray-200 bg-white p-6 text-gray-900">
          <MediaDropzone
            label="Source Video"
            hint="MP4, MOV, MKV, or WebM"
            accept="video/*"
            kind="video"
            file={videoFile}
            onChange={setVideoFile}
            required
          />
          <MediaDropzone
            label="Static Thumbnail"
            hint="JPG, PNG, or WebP"
            accept="image/jpeg,image/png,image/webp"
            kind="image"
            file={staticThumb}
            onChange={setStaticThumb}
          />
          <MediaDropzone
            label="Animated Preview"
            hint="GIF, WebP, or MP4"
            accept="image/gif,image/webp,video/mp4,video/webm"
            kind="animated"
            file={animatedThumb}
            onChange={setAnimatedThumb}
          />

          {uploading && (
            <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3">
              <div className="flex justify-between text-xs font-medium text-blue-900">
                <span>{stage}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-blue-200">
                <div className="h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}

          <button
            type="submit"
            disabled={uploading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {uploading ? 'Uploading...' : 'Upload & Publish'}
          </button>
        </div>
      </form>
    </CreatorShell>
  );
}

