import type { Readable } from 'node:stream';

export interface StorageByteRange {
  start: number;
  end?: number;
}

export interface StorageObjectStream {
  stream: Readable;
  contentType?: string;
  contentLength?: number;
  totalSize?: number;
  contentRange?: string;
}

export interface StorageProvider {
  readonly driverName: 'local' | 's3';
  putObject(key: string, body: Buffer | Uint8Array | Readable, contentType: string, isPrivate?: boolean): Promise<void>;
  putFile(key: string, filePath: string, contentType: string, isPrivate?: boolean): Promise<void>;
  getObjectStream(key: string, range?: StorageByteRange): Promise<StorageObjectStream>;
  getObjectBuffer(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  deletePrefix(prefix: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  getPresignedUploadUrl(key: string, contentType: string, expiresInSeconds?: number): Promise<string | null>;
  getPublicUrl(key: string): string;
}

export function sanitizeStorageKey(key: string): string {
  const normalized = key.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.includes('..') || normalized.includes('\0')) {
    throw new Error(`Invalid storage key: ${key}`);
  }
  return normalized;
}

