import { createReadStream } from 'node:fs';
import type { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { sanitizeStorageKey, type StorageByteRange, type StorageObjectStream, type StorageProvider } from './types.js';

export interface S3StorageConfig {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicCdnUrl?: string;
  forcePathStyle?: boolean;
  disableAcl?: boolean;
}

export class S3StorageProvider implements StorageProvider {
  readonly driverName = 's3' as const;
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicCdnUrl?: string;
  private readonly disableAcl: boolean;

  constructor(config: S3StorageConfig) {
    this.bucket = config.bucket;
    const rawCdn = config.publicCdnUrl?.trim().replace(/\/+$/, '');
    this.publicCdnUrl = rawCdn
      ? /^https?:\/\//i.test(rawCdn)
        ? rawCdn
        : `https://${rawCdn}`
      : undefined;
    this.disableAcl = config.disableAcl ?? Boolean(config.endpoint?.includes('r2.cloudflarestorage.com'));
    this.client = new S3Client({
      region: config.region,
      endpoint: config.endpoint || undefined,
      forcePathStyle: config.forcePathStyle ?? true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async putObject(
    key: string,
    body: Buffer | Uint8Array | Readable,
    contentType: string,
    isPrivate = true
  ): Promise<void> {
    const clean = sanitizeStorageKey(key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: clean,
        Body: body,
        ContentType: contentType,
        ...(this.disableAcl ? {} : { ACL: isPrivate ? 'private' : 'public-read' }),
      })
    );
  }

  async putFile(key: string, filePath: string, contentType: string, isPrivate = true): Promise<void> {
    await this.putObject(key, createReadStream(filePath), contentType, isPrivate);
  }

  async getObjectStream(key: string, range?: StorageByteRange): Promise<StorageObjectStream> {
    const clean = sanitizeStorageKey(key);
    const rangeHeader =
      range !== undefined
        ? `bytes=${Math.max(0, range.start)}-${range.end !== undefined ? range.end : ''}`
        : undefined;
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: clean,
        ...(rangeHeader ? { Range: rangeHeader } : {}),
      })
    );
    if (!res.Body) {
      throw new Error(`Empty S3 body for key: ${clean}`);
    }
    const totalSize = res.ContentRange
      ? Number(res.ContentRange.split('/').pop()) || res.ContentLength
      : res.ContentLength;
    return {
      stream: res.Body as Readable,
      contentType: res.ContentType,
      contentLength: res.ContentLength,
      totalSize,
      contentRange: res.ContentRange,
    };
  }

  async getObjectBuffer(key: string): Promise<Buffer> {
    const { stream } = await this.getObjectStream(key);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async deleteObject(key: string): Promise<void> {
    const clean = sanitizeStorageKey(key);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: clean }));
  }

  async deletePrefix(prefix: string): Promise<void> {
    const clean = sanitizeStorageKey(prefix);
    const list = await this.client.send(
      new ListObjectsV2Command({ Bucket: this.bucket, Prefix: clean })
    );
    const objects = list.Contents?.map((obj) => ({ Key: obj.Key! })).filter((o) => Boolean(o.Key)) ?? [];
    if (objects.length > 0) {
      await this.client.send(
        new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: { Objects: objects },
        })
      );
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const clean = sanitizeStorageKey(key);
      await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: clean }));
      return true;
    } catch {
      return false;
    }
  }

  async getPresignedUploadUrl(key: string, contentType: string, expiresInSeconds = 900): Promise<string> {
    const clean = sanitizeStorageKey(key);
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: clean,
      ContentType: contentType,
      ...(this.disableAcl ? {} : { ACL: 'private' }),
    });
    return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }

  getPublicUrl(key: string): string {
    const clean = sanitizeStorageKey(key);
    if (this.publicCdnUrl) {
      return `${this.publicCdnUrl}/${clean}`;
    }
    return `/api/v1/assets/public/${clean}`;
  }
}

