export interface UploadVideoOptions {
  file: File;
  mode: 'chunked' | 's3-presigned';
  presignedUrl: string | null;
  chunkEndpoint: string;
  contentType: string;
  onProgress: (percent: number) => void;
  onStage?: (stage: string) => void;
}

function putPresignedWithProgress(
  url: string,
  file: File,
  contentType: string,
  onProgress: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.timeout = 120_000;
    xhr.setRequestHeader('Content-Type', contentType);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`Direct storage upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Direct storage network/CORS error'));
    xhr.ontimeout = () => reject(new Error('Direct storage upload timed out'));
    xhr.send(file);
  });
}

async function uploadChunkWithRetry(endpoint: string, offset: number, slice: Blob, retries = 4): Promise<void> {
  const separator = endpoint.includes('?') ? '&' : '?';
  const targetUrl = `${endpoint}${separator}offset=${offset}`;
  let lastError: unknown;
  for (let attempt = 0; attempt < retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90_000);
    try {
      const res = await fetch(targetUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: slice,
        credentials: 'include',
        signal: controller.signal,
      });
      if (res.ok) return;
      const body = await res.json().catch(() => null);
      throw new Error(body?.error?.message || `Chunk upload failed (${res.status})`);
    } catch (err) {
      lastError = err;
      if (attempt < retries - 1) {
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Chunk upload failed');
}

/**
 * Uploads a video file reliably across desktop and mobile browsers.
 * Tries direct S3/R2 presigned PUT with live progress first when configured,
 * and automatically falls back to 2 MB chunked upload with retries if blocked
 * by mobile network drops or bucket CORS.
 */
export async function uploadVideoFile(opts: UploadVideoOptions): Promise<void> {
  const { file, mode, presignedUrl, chunkEndpoint, contentType, onProgress, onStage } = opts;

  if (mode === 's3-presigned' && presignedUrl) {
    try {
      onStage?.('Uploading to cloud storage...');
      await putPresignedWithProgress(presignedUrl, file, contentType, onProgress);
      return;
    } catch {
      onProgress(0);
      onStage?.('Switching to reliable chunked upload...');
    }
  }

  onStage?.('Uploading video chunks...');
  const chunkSize = 4 * 1024 * 1024;
  let offset = 0;
  while (offset < file.size) {
    const slice = file.slice(offset, offset + chunkSize);
    await uploadChunkWithRetry(chunkEndpoint, offset, slice, 4);
    offset += slice.size;
    onProgress(Math.round((offset / file.size) * 100));
  }
}

export async function uploadThumbnailFile(endpoint: string, file: File): Promise<void> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(endpoint, {
    method: 'POST',
    body: fd,
    credentials: 'include',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error?.message || 'Thumbnail upload failed');
  }
}

