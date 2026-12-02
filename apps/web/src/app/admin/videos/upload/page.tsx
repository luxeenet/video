'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, Loader2, CheckCircle2 } from 'lucide-react';
import { AdminShell } from '../../AdminShell';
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

      // Upload thumbnails if provided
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

      // Initiate chunked or S3 presigned upload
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
        if (!putRes.ok) throw new Error('Direct S3 upload failed');
        setProgress(100);
      } else {
        setStage('Uploading video chunks...');
        const chunkSize = 5 * 1024 * 1024; // 5MB chunks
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

      setStage('Finalizing upload & queuing FFmpeg HLS transcoding...');
      await apiFetch(`/api/v1/admin/uploads/${initRes.data.uploadId}/complete`, { method: 'POST' });

      setStage('Upload complete! Redirecting to video details...');
      router.push(`/admin/videos/${videoId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
      setUploading(false);
    }
  };

  return (
    <AdminShell>
      <h1 className="text-xl font-bold text-gray-900">Upload Video</h1>
      <p className="mt-1 text-xs text-gray-500">
        Originals are stored privately and automatically transcoded into adaptive HLS streams.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 max-w-2xl space-y-5 rounded-lg border border-gray-200 bg-white p-6">
        <div>
          <label className="block text-xs font-medium text-gray-700">Title</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 h-10 w-full rounded-md border border-gray-300 px-3 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700">Description</label>
          <textarea
            required
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded-md border border-gray-300 p-3 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-gray-700">Category</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="mt-1 h-10 w-full rounded-md border border-gray-300 px-2 text-sm"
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
            <label className="block text-xs font-medium text-gray-700">Access Type</label>
            <select
              value={accessType}
              onChange={(e) => setAccessType(e.target.value as 'FREE' | 'PAID')}
              className="mt-1 h-10 w-full rounded-md border border-gray-300 px-2 text-sm"
            >
              <option value="PAID">Paid (PPV)</option>
              <option value="FREE">Free</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700">Price (TZS)</label>
            <input
              type="number"
              min={0}
              step={100}
              disabled={accessType === 'FREE'}
              value={accessType === 'FREE' ? '0' : priceTzs}
              onChange={(e) => setPriceTzs(e.target.value)}
              className="mt-1 h-10 w-full rounded-md border border-gray-300 px-3 text-sm disabled:bg-gray-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-gray-700">Tags (comma separated)</label>
            <input
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="documentary, wildlife, 4k"
              className="mt-1 h-10 w-full rounded-md border border-gray-300 px-3 text-sm"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600"
              />
              Feature on Homepage
            </label>
          </div>
        </div>

        <div className="space-y-3 border-t border-gray-100 pt-4">
          <div>
            <label className="block text-xs font-medium text-gray-700">Source Video File (MP4, MOV, MKV, WebM)</label>
            <input
              type="file"
              accept="video/*"
              required
              onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
              className="mt-1 block w-full text-xs text-gray-600"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-gray-700">Static Thumbnail (JPG, PNG, WebP)</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setStaticThumb(e.target.files?.[0] || null)}
                className="mt-1 block w-full text-xs text-gray-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Animated Thumbnail (GIF, WebP, MP4)</label>
              <input
                type="file"
                accept="image/gif,image/webp,video/mp4,video/webm"
                onChange={(e) => setAnimatedThumb(e.target.files?.[0] || null)}
                className="mt-1 block w-full text-xs text-gray-600"
              />
            </div>
          </div>
        </div>

        {uploading && (
          <div className="space-y-2 rounded-md border border-blue-100 bg-blue-50 p-3">
            <div className="flex items-center justify-between text-xs font-medium text-blue-800">
              <span>{stage}</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-blue-200">
              <div className="h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
        )}

        <button
          type="submit"
          disabled={uploading}
          className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {uploading ? 'Uploading...' : 'Create & Upload Video'}
        </button>
      </form>
    </AdminShell>
  );
}

