import { appendFile, open } from 'node:fs/promises';
import path from 'node:path';

const VIDEO_EXT_TO_MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
  '.avi': 'video/x-msvideo',
  '.3gp': 'video/3gpp',
  '.3gpp': 'video/3gpp',
  '.ts': 'video/mp2t',
  '.mts': 'video/mp2t',
  '.flv': 'video/x-flv',
  '.wmv': 'video/x-ms-wmv',
  '.mpeg': 'video/mpeg',
  '.mpg': 'video/mpeg',
};

const IMAGE_EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.avif': 'image/avif',
};

/**
 * Validates and normalizes video MIME types, including mobile browsers that
 * report `video/3gpp`, `application/octet-stream`, or an empty MIME type.
 */
export function normalizeVideoMimeType(mimeType: string | undefined, filename: string): string | null {
  const cleanMime = (mimeType || '').split(';')[0]?.trim().toLowerCase() || '';
  const ext = path.extname(filename).toLowerCase();

  if (cleanMime.startsWith('video/')) {
    return cleanMime;
  }

  if (!cleanMime || cleanMime === 'application/octet-stream' || cleanMime === 'binary/octet-stream') {
    if (!ext) return 'video/mp4';
    return VIDEO_EXT_TO_MIME[ext] ?? null;
  }

  return null;
}

/**
 * Checks whether an uploaded thumbnail image is a valid image format,
 * including mobile formats (HEIC/HEIF) or generic octet-stream with image extensions.
 */
export function isAllowedImageUpload(mimeType: string | undefined, filename: string): boolean {
  const cleanMime = (mimeType || '').split(';')[0]?.trim().toLowerCase() || '';
  const ext = path.extname(filename).toLowerCase();

  if (cleanMime.startsWith('image/')) {
    return true;
  }

  if (!cleanMime || cleanMime === 'application/octet-stream' || cleanMime === 'binary/octet-stream') {
    return Boolean(IMAGE_EXT_TO_MIME[ext]);
  }

  return false;
}

export function getImageFallbackContentType(filename: string, mimeType?: string): string | null {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.avif') return 'image/avif';

  const cleanMime = (mimeType || '').split(';')[0]?.trim().toLowerCase() || '';
  if (['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(cleanMime)) {
    return cleanMime === 'image/jpg' ? 'image/jpeg' : cleanMime;
  }
  return null;
}

/**
 * Writes an upload chunk idempotently at `offset` when provided (preventing duplicate
 * bytes on mobile retry), or appends sequentially when `offset` is omitted.
 */
export async function writeUploadChunk(tempFile: string, buf: Buffer, offsetRaw?: string): Promise<number> {
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : NaN;
  if (Number.isInteger(offset) && offset >= 0) {
    const fh = await open(tempFile, 'a+');
    try {
      await fh.write(buf, 0, buf.length, offset);
      const info = await fh.stat();
      return info.size;
    } finally {
      await fh.close();
    }
  }
  await appendFile(tempFile, buf);
  return buf.length;
}

