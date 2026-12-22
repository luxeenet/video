import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@ppv/database';
import { playbackAuthorizeSchema } from '@ppv/shared';
import { sha256Hex, signPlaybackToken, verifyPlaybackToken } from '../lib/security.js';
import { getAnonymousSessionIdIfPresent } from '../lib/session.js';
import type { RuntimeConfigService } from '../lib/runtimeConfig.js';

export interface StreamingRouteDeps {
  prisma: PrismaClient;
  runtimeConfig: RuntimeConfigService;
  playbackSecret: string;
}

export async function registerStreamingRoutes(app: FastifyInstance, deps: StreamingRouteDeps): Promise<void> {
  const { prisma, runtimeConfig, playbackSecret } = deps;

  app.post(
    '/api/v1/playback/authorize',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const { videoId, accessToken } = playbackAuthorizeSchema.parse(req.body);

      const video = await prisma.video.findUnique({
        where: { id: videoId },
        select: { id: true, status: true, accessType: true, hlsMasterKey: true },
      });

      if (!video || video.status !== 'PUBLISHED') {
        return reply.code(404).send({ error: { code: 'NOT_AVAILABLE', message: 'Video stream not available' } });
      }

      let hasDirectOriginal = false;
      if (!video.hlsMasterKey) {
        const original = await prisma.videoAsset.findFirst({
          where: { videoId: video.id, type: 'ORIGINAL' },
          select: { id: true },
        });
        hasDirectOriginal = Boolean(original);
        if (!hasDirectOriginal) {
          return reply.code(404).send({ error: { code: 'NOT_AVAILABLE', message: 'Video stream not available' } });
        }
      }

      let sessionIdentifier = 'free';

      if (video.accessType === 'PAID') {
        let authorized = false;

        if (accessToken) {
          const entByToken = await prisma.viewingEntitlement.findFirst({
            where: {
              videoId: video.id,
              accessTokenHash: sha256Hex(accessToken),
              status: 'ACTIVE',
            },
            select: { id: true },
          });
          if (entByToken) {
            authorized = true;
            sessionIdentifier = entByToken.id;
          }
        }

        if (!authorized) {
          const anonSessionId = await getAnonymousSessionIdIfPresent(req, prisma);
          if (anonSessionId) {
            const entBySession = await prisma.viewingEntitlement.findFirst({
              where: {
                videoId: video.id,
                anonymousSessionId: anonSessionId,
                status: 'ACTIVE',
              },
              select: { id: true },
            });
            if (entBySession) {
              authorized = true;
              sessionIdentifier = entBySession.id;
            }
          }
        }

        if (!authorized) {
          return reply.code(403).send({
            error: { code: 'PAYMENT_REQUIRED', message: 'Valid purchase entitlement required to watch this video.' },
          });
        }
      }

      const token = signPlaybackToken(
        {
          videoId: video.id,
          sessionId: sessionIdentifier,
          purpose: 'stream',
          exp: Date.now() + 5 * 60 * 1000, // 5-minute short-lived playback token
        },
        playbackSecret
      );

      return {
        data: {
          manifestUrl: video.hlsMasterKey
            ? `/api/v1/stream/${video.id}/master.m3u8?token=${encodeURIComponent(token)}`
            : `/api/v1/stream/${video.id}/direct?token=${encodeURIComponent(token)}`,
          expiresInSeconds: 300,
        },
      };
    }
  );

  // Authorize download for verified paid entitlement only
  app.post(
    '/api/v1/playback/download-authorize',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const { videoId, accessToken } = playbackAuthorizeSchema.parse(req.body);

      const video = await prisma.video.findUnique({
        where: { id: videoId },
        select: { id: true, slug: true, status: true, accessType: true },
      });

      if (!video || video.status !== 'PUBLISHED') {
        return reply.code(404).send({ error: { code: 'NOT_AVAILABLE', message: 'Video not available' } });
      }

      let sessionIdentifier = 'free';

      if (video.accessType === 'PAID') {
        let entitlementId: string | null = null;

        if (accessToken) {
          const entByToken = await prisma.viewingEntitlement.findFirst({
            where: {
              videoId: video.id,
              accessTokenHash: sha256Hex(accessToken),
              status: 'ACTIVE',
            },
            select: { id: true },
          });
          if (entByToken) entitlementId = entByToken.id;
        }

        if (!entitlementId) {
          const anonSessionId = await getAnonymousSessionIdIfPresent(req, prisma);
          if (anonSessionId) {
            const entBySession = await prisma.viewingEntitlement.findFirst({
              where: {
                videoId: video.id,
                anonymousSessionId: anonSessionId,
                status: 'ACTIVE',
              },
              select: { id: true },
            });
            if (entBySession) entitlementId = entBySession.id;
          }
        }

        if (!entitlementId) {
          return reply.code(403).send({
            error: { code: 'PAYMENT_REQUIRED', message: 'Purchase required to download this video.' },
          });
        }

        sessionIdentifier = entitlementId;
      }

      const token = signPlaybackToken(
        {
          videoId: video.id,
          sessionId: sessionIdentifier,
          purpose: 'download',
          exp: Date.now() + 5 * 60 * 1000,
        },
        playbackSecret
      );

      return {
        data: {
          downloadUrl: `/api/v1/download/${video.id}?token=${encodeURIComponent(token)}`,
          expiresInSeconds: 300,
        },
      };
    }
  );

  // Protected download delivery for verified paid purchasers
  app.get('/api/v1/download/:videoId', async (req, reply) => {
    const { videoId } = req.params as { videoId: string };
    const { token } = req.query as { token?: string };

    if (!token) {
      return reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Missing download token' } });
    }

    const verified = verifyPlaybackToken(token, videoId, playbackSecret, 'download');
    if (!verified) {
      return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Invalid or expired download token' } });
    }

    const [video, originalAsset] = await Promise.all([
      prisma.video.findUnique({ where: { id: videoId }, select: { slug: true, status: true } }),
      prisma.videoAsset.findFirst({
        where: { videoId, type: 'ORIGINAL' },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    if (!video || video.status !== 'PUBLISHED' || !originalAsset) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Downloadable video file not found' } });
    }

    const storage = await runtimeConfig.getStorageProvider();
    const exists = await storage.exists(originalAsset.storageKey);
    if (!exists) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video file missing in storage' } });
    }

    const ext = originalAsset.storageKey.split('.').pop() || 'mp4';
    const safeFilename = `${video.slug}.${ext}`;
    const { stream, contentLength } = await storage.getObjectStream(originalAsset.storageKey);

    reply.header('Content-Type', originalAsset.mimeType || 'video/mp4');
    reply.header('Content-Disposition', `attachment; filename="${safeFilename}"`);
    reply.header('Cache-Control', 'no-store');
    if (contentLength !== undefined) {
      reply.header('Content-Length', String(contentLength));
    }
    return reply.send(stream);
  });

  // Protected direct stream for creator-uploaded videos (supports HTTP Range for mobile/seeking)
  app.get('/api/v1/stream/:videoId/direct', async (req, reply) => {
    const { videoId } = req.params as { videoId: string };
    const { token } = req.query as { token?: string };

    if (!token) {
      return reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Missing playback token' } });
    }

    const verified = verifyPlaybackToken(token, videoId, playbackSecret);
    if (!verified) {
      return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Invalid or expired playback token' } });
    }

    const originalAsset = await prisma.videoAsset.findFirst({
      where: { videoId, type: 'ORIGINAL' },
      orderBy: { createdAt: 'desc' },
    });
    if (!originalAsset) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video file not found' } });
    }

    const storage = await runtimeConfig.getStorageProvider();
    const exists = await storage.exists(originalAsset.storageKey);
    if (!exists) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video file missing in storage' } });
    }

    const rangeHeader = req.headers.range;
    let byteRange: { start: number; end?: number } | undefined;
    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
      const start = Number(startStr);
      const end = endStr ? Number(endStr) : undefined;
      if (Number.isInteger(start) && start >= 0 && (end === undefined || (Number.isInteger(end) && end >= start))) {
        byteRange = { start, end };
      }
    }

    const { stream, contentLength, contentRange } = await storage.getObjectStream(originalAsset.storageKey, byteRange);
    reply.header('Content-Type', originalAsset.mimeType || 'video/mp4');
    reply.header('Accept-Ranges', 'bytes');
    reply.header('Cache-Control', 'no-store');
    reply.header('Content-Disposition', 'inline');
    reply.header('X-Content-Type-Options', 'nosniff');
    if (contentLength !== undefined) {
      reply.header('Content-Length', String(contentLength));
    }
    if (byteRange && contentRange) {
      reply.code(206);
      reply.header('Content-Range', contentRange);
    }
    return reply.send(stream);
  });

  // Protected HLS manifest and segment delivery — never serves original files
  app.get('/api/v1/stream/:videoId/*', async (req, reply) => {
    const params = req.params as { videoId: string; '*': string };
    const { videoId } = params;
    const assetPath = (params['*'] || '').replace(/^\/+/, '');
    const { token } = req.query as { token?: string };

    if (!token) {
      return reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Missing playback token' } });
    }

    const verified = verifyPlaybackToken(token, videoId, playbackSecret);
    if (!verified) {
      return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Invalid or expired playback token' } });
    }

    if (!assetPath || assetPath.includes('..') || (!assetPath.endsWith('.m3u8') && !assetPath.endsWith('.ts'))) {
      return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Invalid stream asset path' } });
    }

    const storage = await runtimeConfig.getStorageProvider();
    const storageKey = `hls/${videoId}/${assetPath}`;
    const exists = await storage.exists(storageKey);
    if (!exists) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Stream segment not found' } });
    }

    if (assetPath.endsWith('.m3u8')) {
      const buf = await storage.getObjectBuffer(storageKey);
      const rawPlaylist = buf.toString('utf8');
      const encodedToken = encodeURIComponent(token);

      // Rewrite relative playlist/segment references so every request carries the signed token
      const rewritten = rawPlaylist
        .split(/\r?\n/)
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) return line;
          return `${trimmed}?token=${encodedToken}`;
        })
        .join('\n');

      reply.header('Content-Type', 'application/vnd.apple.mpegurl');
      reply.header('Cache-Control', 'no-store, no-cache, must-revalidate');
      reply.header('X-Content-Type-Options', 'nosniff');
      return reply.send(rewritten);
    }

    const { stream, contentLength } = await storage.getObjectStream(storageKey);
    reply.header('Content-Type', 'video/mp2t');
    reply.header('Cache-Control', 'private, max-age=300');
    reply.header('Content-Disposition', 'inline');
    reply.header('X-Content-Type-Options', 'nosniff');
    if (contentLength !== undefined) {
      reply.header('Content-Length', String(contentLength));
    }
    return reply.send(stream);
  });

  // Public thumbnails and preview clips (never originals or hls)
  app.get('/api/v1/assets/public/*', async (req, reply) => {
    const params = req.params as { '*': string };
    let key = '';
    try {
      key = decodeURIComponent(params['*'] || '').replace(/^\/+/, '');
    } catch {
      return reply.code(400).send({ error: { code: 'BAD_REQUEST', message: 'Invalid asset path' } });
    }
    if (!key || key.includes('..') || !key.startsWith('thumbnails/')) {
      return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Access denied' } });
    }

    const storage = await runtimeConfig.getStorageProvider();
    const exists = await storage.exists(key);
    if (!exists) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Asset not found' } });
    }

    const ext = key.split('.').pop()?.toLowerCase();
    const contentType =
      ext === 'webp'
        ? 'image/webp'
        : ext === 'png'
          ? 'image/png'
          : ext === 'gif'
            ? 'image/gif'
            : ext === 'mp4'
              ? 'video/mp4'
              : ext === 'webm'
                ? 'video/webm'
                : 'image/jpeg';

    const { stream, contentLength } = await storage.getObjectStream(key);
    reply.header('Content-Type', contentType);
    reply.header('Cache-Control', 'public, max-age=86400');
    reply.header('Cross-Origin-Resource-Policy', 'cross-origin');
    if (contentLength !== undefined) {
      reply.header('Content-Length', String(contentLength));
    }
    return reply.send(stream);
  });
}

