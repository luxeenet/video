import 'dotenv/config';
import { createDecipheriv, createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import * as webPush from 'web-push';
import { prisma } from '@ppv/database';
import { LocalStorageProvider, S3StorageProvider, createStorageProviderFromEnv, type StorageProvider } from '@ppv/storage';
import { extractStaticThumbnail, transcodeToHls } from '@ppv/video-processing';

export interface VideoProcessJobData {
  videoId: string;
  originalStorageKey: string;
}

const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
const fallbackStorage = createStorageProviderFromEnv(process.env);

function decryptSetting(stored: string): string {
  if (!stored.startsWith('enc:v1:')) return stored;
  const masterSecret = process.env.SESSION_SECRET || 'dev-session-secret-change-in-production';
  const parts = stored.split(':');
  if (parts.length !== 5) return '';
  const [, , ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || !dataHex) return '';
  const key = createHash('sha256').update(masterSecret).digest();
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
}

async function resolveWorkerRuntimeConfig(): Promise<{ storage: StorageProvider; watermarkText?: string }> {
  try {
    const rows = await prisma.platformSetting.findMany();
    const map = new Map(rows.map((r) => [r.key, decryptSetting(r.value)]));
    const driver = (map.get('storageDriver') || process.env.STORAGE_DRIVER || 'local').toLowerCase();
    const watermarkText = map.get('streamWatermarkText') || process.env.STREAM_WATERMARK_TEXT || undefined;

    if (driver === 'r2' || driver === 's3') {
      const bucket = map.get('s3Bucket') || process.env.S3_BUCKET || '';
      const accessKeyId = map.get('s3AccessKeyId') || process.env.S3_ACCESS_KEY_ID || '';
      const secretAccessKey = map.get('s3SecretAccessKey') || process.env.S3_SECRET_ACCESS_KEY || '';
      const r2AccountId = map.get('r2AccountId') || process.env.R2_ACCOUNT_ID || '';
      const endpoint =
        map.get('s3Endpoint') ||
        process.env.S3_ENDPOINT ||
        (r2AccountId ? `https://${r2AccountId}.r2.cloudflarestorage.com` : undefined);
      if (bucket && accessKeyId && secretAccessKey) {
        const isR2 = driver === 'r2' || Boolean(endpoint?.includes('r2.cloudflarestorage.com'));
        return {
          watermarkText,
          storage: new S3StorageProvider({
            endpoint,
            region: map.get('s3Region') || process.env.S3_REGION || (isR2 ? 'auto' : 'us-east-1'),
            bucket,
            accessKeyId,
            secretAccessKey,
            publicCdnUrl: map.get('s3PublicCdnUrl') || process.env.S3_PUBLIC_CDN_URL,
            forcePathStyle: true,
            disableAcl: isR2,
          }),
        };
      }
    }

    if (driver === 'local') {
      return {
        watermarkText,
        storage: new LocalStorageProvider(process.env.LOCAL_STORAGE_PATH || './storage'),
      };
    }

    return { storage: fallbackStorage, watermarkText };
  } catch {
    return { storage: fallbackStorage, watermarkText: process.env.STREAM_WATERMARK_TEXT || undefined };
  }
}

async function uploadDirectoryRecursive(
  storage: StorageProvider,
  localDir: string,
  storagePrefix: string
): Promise<void> {
  const entries = await readdir(localDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(localDir, entry.name);
    const key = `${storagePrefix}/${entry.name}`;
    if (entry.isDirectory()) {
      await uploadDirectoryRecursive(storage, fullPath, key);
    } else {
      const contentType = entry.name.endsWith('.m3u8')
        ? 'application/vnd.apple.mpegurl'
        : entry.name.endsWith('.ts')
          ? 'video/mp2t'
          : 'application/octet-stream';
      await storage.putFile(key, fullPath, contentType, true);
    }
  }
}

export async function processVideoJob(job: Job<VideoProcessJobData>): Promise<void> {
  const { videoId, originalStorageKey } = job.data;
  const { storage, watermarkText } = await resolveWorkerRuntimeConfig();
  const workDir = await mkdtemp(path.join(tmpdir(), `ppv-job-${videoId}-`));
  const inputPath = path.join(workDir, 'source.mp4');
  const hlsOutDir = path.join(workDir, 'hls');

  try {
    await prisma.video.update({
      where: { id: videoId },
      data: { status: 'PROCESSING', processingError: null },
    });

    const { stream } = await storage.getObjectStream(originalStorageKey);
    await pipeline(stream, createWriteStream(inputPath));

    const result = await transcodeToHls({
      inputPath,
      outputDir: hlsOutDir,
      watermarkText,
    });

    const hlsPrefix = `hls/${videoId}`;
    await uploadDirectoryRecursive(storage, hlsOutDir, hlsPrefix);

    const masterKey = `${hlsPrefix}/master.m3u8`;

    const existingVideo = await prisma.video.findUnique({
      where: { id: videoId },
      select: { staticThumbnailKey: true, publishedAt: true },
    });

    let staticThumbnailKey = existingVideo?.staticThumbnailKey ?? null;
    if (!staticThumbnailKey) {
      const thumbPath = path.join(workDir, 'auto-thumb.webp');
      await extractStaticThumbnail(inputPath, thumbPath, Math.min(2, Math.floor(result.durationSeconds / 2)));
      const thumbKey = `thumbnails/${videoId}/static-auto.webp`;
      await storage.putFile(thumbKey, thumbPath, 'image/webp', false);
      const info = await stat(thumbPath);
      await prisma.videoAsset.create({
        data: {
          videoId,
          type: 'THUMBNAIL_STATIC',
          storageKey: thumbKey,
          mimeType: 'image/webp',
          sizeBytes: BigInt(info.size),
          isPrivate: false,
        },
      });
      staticThumbnailKey = thumbKey;
    }

    await prisma.$transaction(async (tx) => {
      await tx.videoVariant.deleteMany({ where: { videoId } });
      for (const variant of result.variants) {
        await tx.videoVariant.create({
          data: {
            videoId,
            resolution: variant.resolution,
            width: variant.width,
            height: variant.height,
            bitrateKbps: variant.bitrateKbps,
            playlistKey: `${hlsPrefix}/${variant.playlistRelativePath}`,
          },
        });
      }

      await tx.videoAsset.create({
        data: {
          videoId,
          type: 'HLS_MASTER',
          storageKey: masterKey,
          mimeType: 'application/vnd.apple.mpegurl',
          sizeBytes: BigInt(0),
          isPrivate: true,
        },
      });

      await tx.video.update({
        where: { id: videoId },
        data: {
          status: 'PUBLISHED',
          publishedAt: existingVideo?.publishedAt ?? new Date(),
          durationSeconds: result.durationSeconds,
          hlsMasterKey: masterKey,
          staticThumbnailKey,
          processingError: null,
        },
      });
    });

    // Dispatch Web Push notifications for auto-published video
    try {
      const publishedVideo = await prisma.video.findUnique({
        where: { id: videoId },
        select: {
          id: true,
          title: true,
          slug: true,
          platformId: true,
          staticThumbnailKey: true,
          platform: { select: { name: true } },
        },
      });
      if (publishedVideo) {
        const settingRows = await prisma.platformSetting.findMany({
          where: { key: { in: ['vapidPublicKey', 'vapidPrivateKey'] } },
        });
        const sMap = new Map(settingRows.map((r) => [r.key, r.value]));
        const pub = process.env.VAPID_PUBLIC_KEY?.trim() || sMap.get('vapidPublicKey');
        const priv = process.env.VAPID_PRIVATE_KEY?.trim() || sMap.get('vapidPrivateKey');
        if (pub && priv) {
          const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@zambizaleo.online';
          webPush.setVapidDetails(email.startsWith('mailto:') ? email : `mailto:${email}`, pub, priv);
          const subs = await prisma.pushSubscription.findMany({
            where: publishedVideo.platformId ? { platformId: publishedVideo.platformId } : { platformId: null },
            select: { id: true, endpoint: true, p256dh: true, auth: true },
          });
          if (subs.length > 0) {
            const senderName = publishedVideo.platform?.name || process.env.NEXT_PUBLIC_BRAND_NAME || 'Zambizaleo';
            const payload = JSON.stringify({
              title: `Video Mpya • ${senderName}`,
              body: publishedVideo.title,
              url: `/${publishedVideo.slug}`,
              icon: publishedVideo.staticThumbnailKey
                ? storage.getPublicUrl(publishedVideo.staticThumbnailKey)
                : '/icons/icon-192.png',
              badge: '/icons/icon-192.png',
            });
            const expiredIds: string[] = [];
            await Promise.all(
              subs.map(async (sub) => {
                try {
                  await webPush.sendNotification(
                    { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                    payload
                  );
                } catch (err) {
                  const statusCode = (err as { statusCode?: number }).statusCode;
                  if (statusCode === 404 || statusCode === 410) expiredIds.push(sub.id);
                }
              })
            );
            if (expiredIds.length > 0) {
              await prisma.pushSubscription.deleteMany({ where: { id: { in: expiredIds } } });
            }
          }
        }
      }
    } catch {
      // Non-blocking push error
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown processing error';
    await prisma.video.update({
      where: { id: videoId },
      data: {
        status: 'FAILED',
        processingError: message.slice(0, 1000),
      },
    });
    throw err;
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

const worker = new Worker<VideoProcessJobData>('video-processing', processVideoJob, {
  connection,
  concurrency: 1,
});

worker.on('completed', (job) => {
  console.log(`[worker] Completed job ${job.id} for video ${job.data.videoId}`);
});

worker.on('failed', (job, err) => {
  console.error(`[worker] Failed job ${job?.id} for video ${job?.data.videoId}:`, err.message);
});

console.log('[worker] Listening on queue: video-processing');

