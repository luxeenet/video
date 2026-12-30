import { createWriteStream } from 'node:fs';
import { appendFile, mkdir, mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@ppv/database';
import {
  createCategorySchema,
  createPlatformSchema,
  createVideoSchema,
  createWithdrawalSchema,
  creatorLoginSchema,
  creatorRegisterSchema,
  paginationQuerySchema,
  slugify,
  updatePlatformSchema,
  updateVideoSchema,
} from '@ppv/shared';
import { optimizeAnimatedPreview, optimizeStaticImage } from '@ppv/video-processing';
import { z } from 'zod';
import { mapVideoToSummaryDTO } from '../lib/mappers.js';
import {
  getImageFallbackContentType,
  isAllowedImageUpload,
  normalizeVideoMimeType,
  writeUploadChunk,
} from '../lib/mediaValidation.js';
import { sendNewVideoPushNotifications } from '../lib/push.js';
import type { VideoJobQueue } from '../lib/queue.js';
import type { RuntimeConfigService } from '../lib/runtimeConfig.js';
import { generateRandomToken, hashPassword, sha256Hex, verifyPassword } from '../lib/security.js';
import { CREATOR_COOKIE_NAME, isCookieSecure, requireCreator } from '../lib/session.js';

export interface CreatorRouteDeps {
  prisma: PrismaClient;
  runtimeConfig: RuntimeConfigService;
  queue: VideoJobQueue;
}

const RESERVED_SLUGS = new Set([
  'admin',
  'creator',
  'browse',
  'categories',
  'category',
  'search',
  'access',
  'checkout',
  'watch',
  'api',
  'robots.txt',
  'sitemap.xml',
]);

function generateShortKey(length = 10): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = Buffer.from(generateRandomToken(length), 'hex');
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}

export async function registerCreatorRoutes(app: FastifyInstance, deps: CreatorRouteDeps): Promise<void> {
  const { prisma, runtimeConfig, queue } = deps;

  async function assertOwnedPlatform(creatorId: string, platformId: string) {
    return prisma.platform.findFirst({
      where: { id: platformId, ownerId: creatorId },
    });
  }

  async function computePlatformWallet(platformId: string) {
    const dbSettings = await runtimeConfig.getAllDecrypted();
    const rawCommission = Number(dbSettings.get('withdrawalCommissionPercent') ?? '10');
    const commissionPercent = Number.isFinite(rawCommission) ? Math.min(50, Math.max(0, rawCommission)) : 10;

    const [paidAgg, withdrawnAgg] = await Promise.all([
      prisma.purchase.aggregate({
        where: { status: 'PAID', video: { platformId } },
        _sum: { amountTzs: true },
        _count: { id: true },
      }),
      prisma.withdrawalRequest.aggregate({
        where: { platformId, status: { in: ['PENDING', 'APPROVED', 'PAID'] } },
        _sum: { grossAmountTzs: true },
      }),
    ]);

    const grossRevenueTzs = paidAgg._sum.amountTzs ?? 0;
    const totalPurchases = paidAgg._count.id ?? 0;
    const lockedOrWithdrawnTzs = withdrawnAgg._sum.grossAmountTzs ?? 0;
    const availableBalanceTzs = Math.max(0, grossRevenueTzs - lockedOrWithdrawnTzs);

    return {
      grossRevenueTzs,
      totalPurchases,
      lockedOrWithdrawnTzs,
      availableBalanceTzs,
      commissionPercent,
    };
  }

  // --- Creator Auth ---
  app.post(
    '/api/v1/creator/auth/register',
    { config: { rateLimit: { max: 10, timeWindow: '10 minutes' } } },
    async (req, reply) => {
      const body = creatorRegisterSchema.parse(req.body);
      const email = body.email.toLowerCase();

      const existing = await prisma.creatorUser.findUnique({ where: { email }, select: { id: true } });
      if (existing) {
        return reply.code(409).send({ error: { code: 'EMAIL_EXISTS', message: 'Email is already registered' } });
      }

      const creator = await prisma.creatorUser.create({
        data: {
          email,
          name: body.name,
          phone: body.phone || null,
          passwordHash: hashPassword(body.password),
        },
      });

      const rawToken = generateRandomToken(32);
      await prisma.creatorSession.create({
        data: {
          creatorId: creator.id,
          tokenHash: sha256Hex(rawToken),
          ipAddress: req.ip,
          userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14),
        },
      });

      reply.setCookie(CREATOR_COOKIE_NAME, rawToken, {
        path: '/',
        httpOnly: true,
        secure: isCookieSecure(),
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 14,
      });

      return reply.code(201).send({
        data: { id: creator.id, email: creator.email, name: creator.name, phone: creator.phone },
      });
    }
  );

  app.post(
    '/api/v1/creator/auth/login',
    { config: { rateLimit: { max: 15, timeWindow: '5 minutes' } } },
    async (req, reply) => {
      const body = creatorLoginSchema.parse(req.body);
      const creator = await prisma.creatorUser.findUnique({ where: { email: body.email.toLowerCase() } });

      if (!creator || !creator.isActive || !verifyPassword(body.password, creator.passwordHash)) {
        return reply.code(401).send({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } });
      }

      const rawToken = generateRandomToken(32);
      await prisma.creatorSession.create({
        data: {
          creatorId: creator.id,
          tokenHash: sha256Hex(rawToken),
          ipAddress: req.ip,
          userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14),
        },
      });

      reply.setCookie(CREATOR_COOKIE_NAME, rawToken, {
        path: '/',
        httpOnly: true,
        secure: isCookieSecure(),
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 14,
      });

      return {
        data: { id: creator.id, email: creator.email, name: creator.name, phone: creator.phone },
      };
    }
  );

  app.post('/api/v1/creator/auth/logout', async (req, reply) => {
    const token = req.cookies[CREATOR_COOKIE_NAME];
    if (token) {
      await prisma.creatorSession.deleteMany({ where: { tokenHash: sha256Hex(token) } });
    }
    reply.clearCookie(CREATOR_COOKIE_NAME, { path: '/' });
    return { ok: true };
  });

  app.get('/api/v1/creator/auth/me', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    return { data: { id: creator.id, email: creator.email, name: creator.name, phone: creator.phone } };
  });

  // --- Creator Platforms ---
  app.get('/api/v1/creator/platforms', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;

    const platforms = await prisma.platform.findMany({
      where: { ownerId: creator.id },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { videos: true } },
      },
    });

    const enriched = await Promise.all(
      platforms.map(async (p) => {
        const wallet = await computePlatformWallet(p.id);
        return {
          ...p,
          videoCount: p._count.videos,
          ...wallet,
        };
      })
    );

    return { data: enriched };
  });

  app.post('/api/v1/creator/platforms', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;

    const body = createPlatformSchema.parse(req.body);
    let candidateSlug = body.slug ? slugify(body.slug) : generateShortKey(8);

    if (RESERVED_SLUGS.has(candidateSlug.toLowerCase())) {
      return reply.code(400).send({
        error: { code: 'RESERVED_SLUG', message: `"${candidateSlug}" is reserved. Choose another platform link.` },
      });
    }

    if (body.slug) {
      const takenPlatform = await prisma.platform.findUnique({ where: { slug: candidateSlug }, select: { id: true } });
      const takenVideo = await prisma.video.findUnique({ where: { slug: candidateSlug }, select: { id: true } });
      if (takenPlatform || takenVideo) {
        return reply.code(409).send({
          error: { code: 'SLUG_TAKEN', message: 'That platform link is already in use.' },
        });
      }
    } else {
      while (
        RESERVED_SLUGS.has(candidateSlug) ||
        (await prisma.platform.findUnique({ where: { slug: candidateSlug }, select: { id: true } })) ||
        (await prisma.video.findUnique({ where: { slug: candidateSlug }, select: { id: true } }))
      ) {
        candidateSlug = generateShortKey(8);
      }
    }

    const platform = await prisma.platform.create({
      data: {
        ownerId: creator.id,
        name: body.name,
        slug: candidateSlug,
        description: body.description || null,
        templateId: body.templateId,
      },
    });

    return reply.code(201).send({ data: platform });
  });

  app.get('/api/v1/creator/platforms/:platformId', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId } = req.params as { platformId: string };

    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });
    }

    const [wallet, totalVideos, publishedVideos, viewsAgg] = await Promise.all([
      computePlatformWallet(platform.id),
      prisma.video.count({ where: { platformId: platform.id } }),
      prisma.video.count({ where: { platformId: platform.id, status: 'PUBLISHED' } }),
      prisma.video.aggregate({ where: { platformId: platform.id }, _sum: { viewCount: true } }),
    ]);

    return {
      data: {
        platform,
        metrics: {
          totalVideos,
          publishedVideos,
          totalViews: viewsAgg._sum.viewCount ?? 0,
          ...wallet,
        },
      },
    };
  });

  app.patch('/api/v1/creator/platforms/:platformId', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId } = req.params as { platformId: string };

    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });
    }

    const body = updatePlatformSchema.parse(req.body);
    const updated = await prisma.platform.update({
      where: { id: platformId },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.templateId !== undefined ? { templateId: body.templateId } : {}),
      },
    });

    return { data: updated };
  });

  // --- Platform Videos ---
  app.get('/api/v1/creator/platforms/:platformId/videos', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId } = req.params as { platformId: string };
    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });

    const { page, limit } = paginationQuerySchema.parse(req.query);
    const [total, items] = await Promise.all([
      prisma.video.count({ where: { platformId } }),
      prisma.video.findMany({
        where: { platformId },
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          variants: { select: { resolution: true } },
        },
      }),
    ]);

    const storage = await runtimeConfig.getStorageProvider();
    return {
      data: items.map((v) => ({
        ...mapVideoToSummaryDTO(v, storage),
        processingError: v.processingError,
        hasHls: Boolean(v.hlsMasterKey),
        variants: v.variants.map((vr) => vr.resolution),
      })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  });

  app.post('/api/v1/creator/platforms/:platformId/videos', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId } = req.params as { platformId: string };
    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });

    const body = createVideoSchema.parse(req.body);
    let uniqueSlug = body.slug ? slugify(body.slug) : generateShortKey(12);
    while (
      RESERVED_SLUGS.has(uniqueSlug) ||
      (await prisma.video.findUnique({ where: { slug: uniqueSlug }, select: { id: true } })) ||
      (await prisma.platform.findUnique({ where: { slug: uniqueSlug }, select: { id: true } }))
    ) {
      uniqueSlug = generateShortKey(12);
    }

    const video = await prisma.video.create({
      data: {
        platformId,
        title: body.title,
        slug: uniqueSlug,
        description: body.description,
        categoryId: body.categoryId ?? null,
        tags: body.tags.map((t) => t.toLowerCase()),
        accessType: body.accessType,
        priceTzs: body.accessType === 'FREE' ? 0 : body.priceTzs,
        currency: 'TZS',
        status: 'DRAFT',
        isFeatured: body.isFeatured,
      },
      include: { category: { select: { id: true, name: true, slug: true } } },
    });

    const storage = await runtimeConfig.getStorageProvider();
    return reply.code(201).send({ data: mapVideoToSummaryDTO(video, storage) });
  });

  app.get('/api/v1/creator/platforms/:platformId/videos/:videoId', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId, videoId } = req.params as { platformId: string; videoId: string };
    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });

    const video = await prisma.video.findFirst({
      where: { id: videoId, platformId },
      include: { category: { select: { id: true, name: true, slug: true } }, variants: true },
    });
    if (!video) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });

    const storage = await runtimeConfig.getStorageProvider();
    return {
      data: {
        ...mapVideoToSummaryDTO(video, storage),
        processingError: video.processingError,
        hasHls: Boolean(video.hlsMasterKey),
        variants: video.variants,
      },
    };
  });

  app.patch('/api/v1/creator/platforms/:platformId/videos/:videoId', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId, videoId } = req.params as { platformId: string; videoId: string };
    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });

    const existing = await prisma.video.findFirst({ where: { id: videoId, platformId } });
    if (!existing) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });

    const body = updateVideoSchema.parse(req.body);
    if (body.status === 'PUBLISHED' && !existing.hlsMasterKey) {
      const hasOriginal = await prisma.videoAsset.findFirst({
        where: { videoId, type: 'ORIGINAL' },
        select: { id: true },
      });
      if (!hasOriginal) {
        return reply.code(400).send({ error: { code: 'VIDEO_NOT_UPLOADED', message: 'Upload a video file first.' } });
      }
    }

    const nextAccessType = body.accessType ?? existing.accessType;
    const nextPrice = nextAccessType === 'FREE' ? 0 : (body.priceTzs ?? existing.priceTzs);

    const updated = await prisma.video.update({
      where: { id: videoId },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.categoryId !== undefined ? { categoryId: body.categoryId } : {}),
        ...(body.accessType !== undefined ? { accessType: nextAccessType } : {}),
        priceTzs: nextPrice,
        ...(body.isFeatured !== undefined ? { isFeatured: body.isFeatured } : {}),
        ...(body.status !== undefined
          ? {
              status: body.status,
              publishedAt: body.status === 'PUBLISHED' && !existing.publishedAt ? new Date() : existing.publishedAt,
            }
          : {}),
      },
      include: { category: { select: { id: true, name: true, slug: true } } },
    });

    const storage = await runtimeConfig.getStorageProvider();
    if (body.status === 'PUBLISHED' && existing.status !== 'PUBLISHED') {
      void sendNewVideoPushNotifications(prisma, {
        id: updated.id,
        title: updated.title,
        slug: updated.slug,
        platformId: platform.id,
        platformName: platform.name,
        staticThumbnailUrl: updated.staticThumbnailKey ? storage.getPublicUrl(updated.staticThumbnailKey) : null,
      });
    }
    return { data: mapVideoToSummaryDTO(updated, storage) };
  });

  app.delete('/api/v1/creator/platforms/:platformId/videos/:videoId', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId, videoId } = req.params as { platformId: string; videoId: string };
    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });

    const existing = await prisma.video.findFirst({ where: { id: videoId, platformId } });
    if (!existing) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });

    const purchaseCount = await prisma.purchase.count({ where: { videoId } });
    if (purchaseCount > 0) {
      await prisma.video.update({ where: { id: videoId }, data: { status: 'UNPUBLISHED' } });
      return { ok: true, unpublishedInstead: true };
    }

    const storage = await runtimeConfig.getStorageProvider();
    await prisma.video.delete({ where: { id: videoId } });
    await storage.deletePrefix(`originals/${videoId}`);
    await storage.deletePrefix(`hls/${videoId}`);
    await storage.deletePrefix(`thumbnails/${videoId}`);
    return { ok: true, unpublishedInstead: false };
  });

  // --- Platform Uploads (Uses shared R2/S3/Local storage & BullMQ FFmpeg worker) ---
  app.post('/api/v1/creator/platforms/:platformId/uploads/initiate', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId } = req.params as { platformId: string };
    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });

    const body = z
      .object({
        videoId: z.string().min(1),
        filename: z.string().min(1).max(255),
        mimeType: z.string().max(120).optional().default(''),
        totalBytes: z.number().int().positive(),
      })
      .parse(req.body);

    const normalizedMime = normalizeVideoMimeType(body.mimeType, body.filename);
    if (!normalizedMime) {
      return reply.code(400).send({ error: { code: 'INVALID_FILE_TYPE', message: 'Unsupported video format.' } });
    }

    const video = await prisma.video.findFirst({ where: { id: body.videoId, platformId }, select: { id: true } });
    if (!video) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });

    const ext = path.extname(body.filename) || '.mp4';
    const storageKey = `originals/${body.videoId}/source${ext}`;
    const session = await prisma.uploadSession.create({
      data: {
        videoId: body.videoId,
        filename: body.filename,
        mimeType: normalizedMime,
        totalBytes: BigInt(body.totalBytes),
        storageKey,
        status: 'INITIATED',
      },
    });

    const storage = await runtimeConfig.getStorageProvider();
    const presignedUrl = await storage.getPresignedUploadUrl(storageKey, normalizedMime, 3600);

    return reply.code(201).send({
      data: {
        uploadId: session.id,
        storageKey,
        mode: presignedUrl ? 's3-presigned' : 'chunked',
        presignedUrl,
      },
    });
  });

  app.put('/api/v1/creator/uploads/:uploadId/chunk', { config: { rateLimit: false } }, async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { uploadId } = req.params as { uploadId: string };
    const { offset } = req.query as { offset?: string };

    const session = await prisma.uploadSession.findUnique({
      where: { id: uploadId },
      include: { video: { include: { platform: true } } },
    });
    if (!session || session.video.platform?.ownerId !== creator.id) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Upload session not found' } });
    }

    const tempUploadDir = path.join(tmpdir(), 'ppv-uploads');
    await mkdir(tempUploadDir, { recursive: true });
    const tempFile = path.join(tempUploadDir, `${uploadId}.part`);

    const chunks: Buffer[] = [];
    for await (const chunk of req.raw) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const buf = Buffer.concat(chunks);
    const writtenSize = await writeUploadChunk(tempFile, buf, offset);

    const updated = await prisma.uploadSession.update({
      where: { id: uploadId },
      data: {
        status: 'UPLOADING',
        receivedBytes: offset !== undefined ? BigInt(writtenSize) : { increment: BigInt(buf.length) },
      },
    });

    return {
      data: {
        uploadId: updated.id,
        receivedBytes: Number(updated.receivedBytes),
        totalBytes: Number(updated.totalBytes),
      },
    };
  });

  app.post('/api/v1/creator/uploads/:uploadId/complete', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { uploadId } = req.params as { uploadId: string };

    const session = await prisma.uploadSession.findUnique({
      where: { id: uploadId },
      include: { video: { include: { platform: true } } },
    });
    if (!session || session.video.platform?.ownerId !== creator.id) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Upload session not found' } });
    }

    const storage = await runtimeConfig.getStorageProvider();
    const tempFile = path.join(tmpdir(), 'ppv-uploads', `${uploadId}.part`);
    const now = new Date();
    try {
      const info = await stat(tempFile);
      await storage.putFile(session.storageKey, tempFile, session.mimeType, true);
      await rm(tempFile, { force: true });
      await prisma.$transaction([
        prisma.uploadSession.update({ where: { id: uploadId }, data: { status: 'COMPLETED', receivedBytes: BigInt(info.size) } }),
        prisma.videoAsset.create({
          data: {
            videoId: session.videoId,
            type: 'ORIGINAL',
            storageKey: session.storageKey,
            mimeType: session.mimeType,
            sizeBytes: BigInt(info.size),
            isPrivate: true,
          },
        }),
        prisma.video.update({
          where: { id: session.videoId },
          data: {
            status: 'PUBLISHED',
            publishedAt: session.video.publishedAt ?? now,
            processingError: null,
          },
        }),
      ]);
    } catch {
      const exists = await storage.exists(session.storageKey);
      if (!exists) {
        return reply.code(400).send({ error: { code: 'UPLOAD_MISSING', message: 'Uploaded file not found in storage' } });
      }
      await prisma.$transaction([
        prisma.uploadSession.update({ where: { id: uploadId }, data: { status: 'COMPLETED' } }),
        prisma.videoAsset.create({
          data: {
            videoId: session.videoId,
            type: 'ORIGINAL',
            storageKey: session.storageKey,
            mimeType: session.mimeType,
            sizeBytes: session.totalBytes,
            isPrivate: true,
          },
        }),
        prisma.video.update({
          where: { id: session.videoId },
          data: {
            status: 'PUBLISHED',
            publishedAt: session.video.publishedAt ?? now,
            processingError: null,
          },
        }),
      ]);
    }

    void sendNewVideoPushNotifications(prisma, {
      id: session.video.id,
      title: session.video.title,
      slug: session.video.slug,
      platformId: session.video.platformId,
      platformName: session.video.platform?.name,
      staticThumbnailUrl: session.video.staticThumbnailKey
        ? storage.getPublicUrl(session.video.staticThumbnailKey)
        : null,
    });

    return { ok: true, videoId: session.videoId, status: 'PUBLISHED' };
  });

  app.post('/api/v1/creator/platforms/:platformId/videos/:videoId/thumbnails', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId, videoId } = req.params as { platformId: string; videoId: string };
    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });

    const video = await prisma.video.findFirst({ where: { id: videoId, platformId }, select: { id: true } });
    if (!video) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });

    const file = await req.file();
    if (!file) return reply.code(400).send({ error: { code: 'BAD_REQUEST', message: 'No file uploaded' } });

    const storage = await runtimeConfig.getStorageProvider();
    const kind = ((req.query as { kind?: string }).kind || 'static').toLowerCase();
    const workDir = await mkdtemp(path.join(tmpdir(), `ppv-cthumb-${videoId}-`));

    try {
      const rawPath = path.join(workDir, `input${path.extname(file.filename) || '.bin'}`);
      await pipeline(file.file, createWriteStream(rawPath));

      if (kind === 'animated') {
        const outPath = path.join(workDir, 'animated.webp');
        await optimizeAnimatedPreview(rawPath, outPath);
        const key = `thumbnails/${videoId}/animated-${Date.now()}.webp`;
        await storage.putFile(key, outPath, 'image/webp', false);
        await prisma.video.update({ where: { id: videoId }, data: { animatedThumbnailKey: key } });
        return { data: { animatedThumbnailUrl: storage.getPublicUrl(key) } };
      }

      if (!isAllowedImageUpload(file.mimetype, file.filename)) {
        return reply.code(400).send({ error: { code: 'INVALID_IMAGE', message: 'Unsupported image format' } });
      }
      const outPath = path.join(workDir, 'static.webp');
      try {
        await optimizeStaticImage(rawPath, outPath);
        const key = `thumbnails/${videoId}/static-${Date.now()}.webp`;
        await storage.putFile(key, outPath, 'image/webp', false);
        await prisma.video.update({ where: { id: videoId }, data: { staticThumbnailKey: key } });
        return { data: { staticThumbnailUrl: storage.getPublicUrl(key) } };
      } catch {
        const fallbackContentType = getImageFallbackContentType(file.filename, file.mimetype);
        if (!fallbackContentType) {
          return reply.code(400).send({
            error: { code: 'INVALID_IMAGE', message: 'Could not process image. Please use JPG, PNG, or WebP.' },
          });
        }
        const ext = path.extname(file.filename).toLowerCase() || '.jpg';
        const key = `thumbnails/${videoId}/static-${Date.now()}${ext}`;
        await storage.putFile(key, rawPath, fallbackContentType, false);
        await prisma.video.update({ where: { id: videoId }, data: { staticThumbnailKey: key } });
        return { data: { staticThumbnailUrl: storage.getPublicUrl(key) } };
      }
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  });

  // --- Platform Categories ---
  app.get('/api/v1/creator/platforms/:platformId/categories', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId } = req.params as { platformId: string };
    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });

    const categories = await prisma.category.findMany({
      where: { platformId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return { data: categories };
  });

  app.post('/api/v1/creator/platforms/:platformId/categories', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId } = req.params as { platformId: string };
    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });

    const body = createCategorySchema.parse(req.body);
    const catSlug = `${platform.slug}-${slugify(body.slug || body.name)}`;
    const cat = await prisma.category.create({
      data: {
        platformId,
        name: body.name,
        slug: catSlug,
        description: body.description,
        sortOrder: body.sortOrder,
      },
    });
    return reply.code(201).send({ data: cat });
  });

  // --- Platform Wallet & Cash-Out (Withdrawals) ---
  app.get('/api/v1/creator/platforms/:platformId/withdrawals', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId } = req.params as { platformId: string };
    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });

    const [wallet, withdrawals] = await Promise.all([
      computePlatformWallet(platformId),
      prisma.withdrawalRequest.findMany({
        where: { platformId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    return { data: { wallet, withdrawals } };
  });

  app.post('/api/v1/creator/platforms/:platformId/withdrawals', async (req, reply) => {
    const creator = await requireCreator(req, reply, prisma);
    if (!creator) return;
    const { platformId } = req.params as { platformId: string };
    const platform = await assertOwnedPlatform(creator.id, platformId);
    if (!platform) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });

    const body = createWithdrawalSchema.parse(req.body);
    const dbSettings = await runtimeConfig.getAllDecrypted();
    const rawCommission = Number(dbSettings.get('withdrawalCommissionPercent') ?? '10');
    const commissionPercent = Number.isFinite(rawCommission)
      ? Math.min(50, Math.max(0, rawCommission))
      : 10;

    const result = await prisma.$transaction(async (tx) => {
      const [paidAgg, withdrawnAgg] = await Promise.all([
        tx.purchase.aggregate({
          where: { status: 'PAID', video: { platformId } },
          _sum: { amountTzs: true },
        }),
        tx.withdrawalRequest.aggregate({
          where: { platformId, status: { in: ['PENDING', 'APPROVED', 'PAID'] } },
          _sum: { grossAmountTzs: true },
        }),
      ]);

      const grossRevenueTzs = paidAgg._sum.amountTzs ?? 0;
      const lockedOrWithdrawnTzs = withdrawnAgg._sum.grossAmountTzs ?? 0;
      const availableBalanceTzs = Math.max(0, grossRevenueTzs - lockedOrWithdrawnTzs);

      if (body.grossAmountTzs > availableBalanceTzs) {
        return { error: availableBalanceTzs } as const;
      }

      const feeTzs = Math.round((body.grossAmountTzs * commissionPercent) / 100);
      const netAmountTzs = Math.max(0, body.grossAmountTzs - feeTzs);

      const created = await tx.withdrawalRequest.create({
        data: {
          platformId,
          creatorId: creator.id,
          grossAmountTzs: body.grossAmountTzs,
          commissionPercent,
          feeTzs,
          netAmountTzs,
          method: body.method,
          accountNumber: body.accountNumber,
          accountName: body.accountName,
          status: 'PENDING',
        },
      });
      return { data: created } as const;
    });

    if ('error' in result) {
      return reply.code(400).send({
        error: {
          code: 'INSUFFICIENT_BALANCE',
          message: `Insufficient available balance (${result.error} TZS).`,
        },
      });
    }

    return reply.code(201).send({ data: result.data });
  });
}

