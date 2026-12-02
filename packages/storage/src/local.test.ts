import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { LocalStorageProvider } from './local.js';
import { sanitizeStorageKey } from './types.js';

describe('@ppv/storage LocalStorageProvider', () => {
  let tempDir: string;
  let storage: LocalStorageProvider;

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(tmpdir(), 'ppv-storage-test-'));
    storage = new LocalStorageProvider(tempDir, 'http://localhost:4000/api/v1/assets/public');
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('stores, reads, checks existence, and deletes objects', async () => {
    const key = 'originals/video-1/source.mp4';
    await storage.putObject(key, Buffer.from('hello-video'), 'video/mp4', true);
    expect(await storage.exists(key)).toBe(true);

    const buf = await storage.getObjectBuffer(key);
    expect(buf.toString('utf8')).toBe('hello-video');

    await storage.deleteObject(key);
    expect(await storage.exists(key)).toBe(false);
  });

  it('rejects path traversal keys', () => {
    expect(() => sanitizeStorageKey('../etc/passwd')).toThrow();
    expect(() => sanitizeStorageKey('originals/../../secret')).toThrow();
  });

  it('generates public URLs', () => {
    expect(storage.getPublicUrl('thumbnails/v1/static.webp')).toBe(
      'http://localhost:4000/api/v1/assets/public/thumbnails/v1/static.webp'
    );
  });
});

