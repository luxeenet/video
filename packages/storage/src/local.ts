import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { sanitizeStorageKey, type StorageByteRange, type StorageObjectStream, type StorageProvider } from './types.js';

export class LocalStorageProvider implements StorageProvider {
  readonly driverName = 'local' as const;
  private readonly rootDir: string;
  private readonly publicBaseUrl: string;

  constructor(rootDir: string, publicBaseUrl = '/api/v1/assets/public') {
    this.rootDir = path.resolve(rootDir);
    this.publicBaseUrl = publicBaseUrl.replace(/\/+$/, '');
  }

  private resolveSafePath(key: string): string {
    const clean = sanitizeStorageKey(key);
    const target = path.resolve(this.rootDir, clean);
    if (!target.startsWith(this.rootDir + path.sep) && target !== this.rootDir) {
      throw new Error(`Path traversal rejected for key: ${key}`);
    }
    return target;
  }

  async putObject(
    key: string,
    body: Buffer | Uint8Array | Readable,
    _contentType: string,
    _isPrivate = true
  ): Promise<void> {
    const target = this.resolveSafePath(key);
    await mkdir(path.dirname(target), { recursive: true });
    if (Buffer.isBuffer(body) || body instanceof Uint8Array) {
      await writeFile(target, body);
      return;
    }
    await pipeline(body, createWriteStream(target));
  }

  async putFile(key: string, filePath: string, _contentType: string, _isPrivate = true): Promise<void> {
    const target = this.resolveSafePath(key);
    await mkdir(path.dirname(target), { recursive: true });
    await pipeline(createReadStream(filePath), createWriteStream(target));
  }

  async getObjectStream(key: string, range?: StorageByteRange): Promise<StorageObjectStream> {
    const target = this.resolveSafePath(key);
    const info = await stat(target);
    if (range) {
      const start = Math.max(0, range.start);
      const end = Math.min(info.size - 1, range.end ?? info.size - 1);
      return {
        stream: createReadStream(target, { start, end }),
        contentLength: Math.max(0, end - start + 1),
        totalSize: info.size,
        contentRange: `bytes ${start}-${end}/${info.size}`,
      };
    }
    return {
      stream: createReadStream(target),
      contentLength: info.size,
      totalSize: info.size,
    };
  }

  async getObjectBuffer(key: string): Promise<Buffer> {
    const target = this.resolveSafePath(key);
    return readFile(target);
  }

  async deleteObject(key: string): Promise<void> {
    const target = this.resolveSafePath(key);
    await rm(target, { force: true });
  }

  async deletePrefix(prefix: string): Promise<void> {
    const target = this.resolveSafePath(prefix);
    await rm(target, { recursive: true, force: true });
  }

  async exists(key: string): Promise<boolean> {
    try {
      const target = this.resolveSafePath(key);
      await stat(target);
      return true;
    } catch {
      return false;
    }
  }

  async getPresignedUploadUrl(): Promise<string | null> {
    return null;
  }

  getPublicUrl(key: string): string {
    const clean = sanitizeStorageKey(key);
    return `${this.publicBaseUrl}/${clean}`;
  }
}

