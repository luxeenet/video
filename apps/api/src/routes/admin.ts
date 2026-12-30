import { createWriteStream } from 'node:fs';
import { appendFile, mkdir, mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@ppv/database';
import {
  adminLoginSchema,
  createAdminUserSchema,
  createCategorySchema,
  createVideoSchema,
  paginationQuerySchema,
  slugify,
  updateCategorySchema,
  updateSettingsSchema,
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
import { SECRET_SETTING_KEYS, type RuntimeConfigService } from '../lib/runtimeConfig.js';
import { generateRandomToken, hashPassword, sha256Hex, verifyPassword } from '../lib/security.js';
import { ADMIN_COOKIE_NAME, isCookieSecure, requireAdmin } from '../lib/session.js';

export interface AdminRouteDeps {
  prisma: PrismaClient;
  runtimeConfig: RuntimeConfigService;
  queue: VideoJobQueue;
}

export async function registerAdminRoutes(app: FastifyInstance, deps: AdminRouteDeps): Promise<void> {
  const { prisma, runtimeConfig, queue } = deps;

  async function logAudit(
    adminId: string | null,
    action: string,
    entityType: string,
    entityId?: string,
    metadata?: unknown,
    ipAddress?: string
  ) {
    await prisma.adminAuditLog.create({
      data: {
        adminId,
        action,
        entityType,
        entityId: entityId ?? null,
        metadata: (metadata ?? {}) as object,
        ipAddress: ipAddress ?? null,
      },
    });
  }

  // --- Auth ---
  app.post(
    '/api/v1/admin/auth/login',
    { config: { rateLimit: { max: 10, timeWindow: '5 minutes' } } },
    async (req, reply) => {
      const { email, password } = adminLoginSchema.parse(req.body);
      const admin = await prisma.admin.findUnique({ where: { email: email.toLowerCase() } });

      if (!admin || !admin.isActive || !verifyPassword(password, admin.passwordHash)) {
        return reply.code(401).send({
          error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
        });
      }

      const rawToken = generateRandomToken(32);
      const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 12); // 12 hours

      await prisma.$transaction([
        prisma.adminSession.create({
          data: {
            adminId: admin.id,
            tokenHash: sha256Hex(rawToken),
            ipAddress: req.ip,
            userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
            expiresAt,
          },
        }),
        prisma.admin.update({
          where: { id: admin.id },
          data: { lastLoginAt: new Date() },
        }),
      ]);

      await logAudit(admin.id, 'ADMIN_LOGIN', 'Admin', admin.id, {}, req.ip);

      reply.setCookie(ADMIN_COOKIE_NAME, rawToken, {
        path: '/',
        httpOnly: true,
        secure: isCookieSecure(),
        sameSite: 'lax',
        maxAge: 60 * 60 * 12,
      });

      return {
        data: {
          id: admin.id,
          email: admin.email,
          name: admin.name,
          role: admin.role,
        },
      };
    }
  );

  app.post('/api/v1/admin/auth/logout', async (req, reply) => {
    const token = req.cookies[ADMIN_COOKIE_NAME];
    if (token) {
      await prisma.adminSession.deleteMany({ where: { tokenHash: sha256Hex(token) } });
    }
    reply.clearCookie(ADMIN_COOKIE_NAME, { path: '/' });
    return { ok: true };
  });

  app.get('/api/v1/admin/auth/me', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma);
    if (!admin) return;
    return { data: { id: admin.id, email: admin.email, name: admin.name, role: admin.role } };
  });

  // --- Dashboard ---
  app.get('/api/v1/admin/dashboard', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma);
    if (!admin) return;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalVideos,
      publishedVideos,
      viewsAgg,
      totalPurchases,
      paidRevenueAgg,
      todaySalesAgg,
      pendingPayments,
      failedPayments,
      mostViewed,
      topRevenueRows,
    ] = await Promise.all([
      prisma.video.count(),
      prisma.video.count({ where: { status: 'PUBLISHED' } }),
      prisma.video.aggregate({ _sum: { viewCount: true } }),
      prisma.purchase.count({ where: { status: 'PAID' } }),
      prisma.purchase.aggregate({ where: { status: 'PAID' }, _sum: { amountTzs: true } }),
      prisma.purchase.aggregate({
        where: { status: 'PAID', paidAt: { gte: startOfToday } },
        _sum: { amountTzs: true },
        _count: { id: true },
      }),
      prisma.purchase.count({ where: { status: { in: ['INITIATED', 'PENDING'] } } }),
      prisma.purchase.count({ where: { status: { in: ['FAILED', 'CANCELLED', 'EXPIRED'] } } }),
      prisma.video.findMany({
        orderBy: { viewCount: 'desc' },
        take: 5,
        select: { id: true, title: true, slug: true, viewCount: true, accessType: true, priceTzs: true },
      }),
      prisma.purchase.groupBy({
        by: ['videoId'],
        where: { status: 'PAID' },
        _sum: { amountTzs: true },
        _count: { id: true },
        orderBy: { _sum: { amountTzs: 'desc' } },
        take: 5,
      }),
    ]);

    const topVideoIds = topRevenueRows.map((r) => r.videoId);
    const topVideosMap = new Map(
      (
        await prisma.video.findMany({
          where: { id: { in: topVideoIds } },
          select: { id: true, title: true, slug: true },
        })
      ).map((v) => [v.id, v])
    );

    const highestRevenueVideos = topRevenueRows.map((r) => ({
      videoId: r.videoId,
      title: topVideosMap.get(r.videoId)?.title ?? 'Unknown Video',
      slug: topVideosMap.get(r.videoId)?.slug ?? '',
      revenueTzs: r._sum.amountTzs ?? 0,
      purchaseCount: r._count.id,
    }));

    return {
      data: {
        totalVideos,
        publishedVideos,
        totalViews: viewsAgg._sum.viewCount ?? 0,
        totalPurchases,
        verifiedRevenueTzs: paidRevenueAgg._sum.amountTzs ?? 0,
        todaySalesTzs: todaySalesAgg._sum.amountTzs ?? 0,
        todaySalesCount: todaySalesAgg._count.id ?? 0,
        pendingPayments,
        failedPayments,
        mostViewedVideos: mostViewed,
        highestRevenueVideos,
      },
    };
  });

  // --- Videos CRUD ---
  app.get('/api/v1/admin/videos', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma);
    if (!admin) return;

    const { page, limit } = paginationQuerySchema.parse(req.query);
    const [total, items] = await Promise.all([
      prisma.video.count(),
      prisma.video.findMany({
        orderBy: { createdAt: 'desc' },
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
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  });

  app.post('/api/v1/admin/videos', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN', 'EDITOR']);
    if (!admin) return;

    const body = createVideoSchema.parse(req.body);
    const generateRandomKey = () => {
      const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
      const bytes = Buffer.from(generateRandomToken(12), 'hex');
      let out = '';
      for (let i = 0; i < 12; i++) {
        out += alphabet[bytes[i]! % alphabet.length];
      }
      return out;
    };

    let uniqueSlug = body.slug ? slugify(body.slug) : generateRandomKey();
    while (await prisma.video.findUnique({ where: { slug: uniqueSlug }, select: { id: true } })) {
      uniqueSlug = generateRandomKey();
    }

    const video = await prisma.video.create({
      data: {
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

    if (body.relatedVideoIds && body.relatedVideoIds.length > 0) {
      await prisma.videoRelation.createMany({
        data: body.relatedVideoIds
          .filter((rid) => rid !== video.id)
          .map((rid, idx) => ({ sourceVideoId: video.id, relatedVideoId: rid, sortOrder: idx })),
        skipDuplicates: true,
      });
    }

    const storage = await runtimeConfig.getStorageProvider();
    await logAudit(admin.id, 'VIDEO_CREATE', 'Video', video.id, { title: video.title }, req.ip);

    return reply.code(201).send({ data: mapVideoToSummaryDTO(video, storage) });
  });

  app.get('/api/v1/admin/videos/:id', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma);
    if (!admin) return;

    const { id } = req.params as { id: string };
    const video = await prisma.video.findUnique({
      where: { id },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        variants: true,
        relatedFrom: { orderBy: { sortOrder: 'asc' }, select: { relatedVideoId: true } },
      },
    });
    if (!video) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });
    }

    const storage = await runtimeConfig.getStorageProvider();
    return {
      data: {
        ...mapVideoToSummaryDTO(video, storage),
        processingError: video.processingError,
        hasHls: Boolean(video.hlsMasterKey),
        variants: video.variants,
        relatedVideoIds: video.relatedFrom.map((r) => r.relatedVideoId),
      },
    };
  });

  app.patch('/api/v1/admin/videos/:id', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN', 'EDITOR']);
    if (!admin) return;

    const { id } = req.params as { id: string };
    const body = updateVideoSchema.parse(req.body);
    const existing = await prisma.video.findUnique({ where: { id } });
    if (!existing) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });
    }

    if (body.status === 'PUBLISHED' && !existing.hlsMasterKey) {
      return reply.code(400).send({
        error: {
          code: 'VIDEO_NOT_PROCESSED',
          message: 'Video must be uploaded and processed into HLS before publishing.',
        },
      });
    }

    const nextAccessType = body.accessType ?? existing.accessType;
    const nextPrice = nextAccessType === 'FREE' ? 0 : (body.priceTzs ?? existing.priceTzs);

    const updated = await prisma.video.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.slug !== undefined ? { slug: slugify(body.slug) } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.categoryId !== undefined ? { categoryId: body.categoryId } : {}),
        ...(body.tags !== undefined ? { tags: body.tags.map((t) => t.toLowerCase()) } : {}),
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

    if (body.relatedVideoIds !== undefined) {
      await prisma.videoRelation.deleteMany({ where: { sourceVideoId: id } });
      if (body.relatedVideoIds.length > 0) {
        await prisma.videoRelation.createMany({
          data: body.relatedVideoIds
            .filter((rid) => rid !== id)
            .map((rid, idx) => ({ sourceVideoId: id, relatedVideoId: rid, sortOrder: idx })),
          skipDuplicates: true,
        });
      }
    }

    const storage = await runtimeConfig.getStorageProvider();
    if (body.status === 'PUBLISHED' && existing.status !== 'PUBLISHED') {
      void sendNewVideoPushNotifications(prisma, {
        id: updated.id,
        title: updated.title,
        slug: updated.slug,
        platformId: updated.platformId,
        staticThumbnailUrl: updated.staticThumbnailKey ? storage.getPublicUrl(updated.staticThumbnailKey) : null,
      });
    }
    await logAudit(admin.id, 'VIDEO_UPDATE', 'Video', id, { changes: Object.keys(body) }, req.ip);

    return { data: mapVideoToSummaryDTO(updated, storage) };
  });

  app.delete('/api/v1/admin/videos/:id', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;

    const { id } = req.params as { id: string };
    const purchaseCount = await prisma.purchase.count({ where: { videoId: id } });
    if (purchaseCount > 0) {
      // Safe retention rule: preserve financial records and unpublish instead of deleting
      await prisma.video.update({
        where: { id },
        data: { status: 'UNPUBLISHED' },
      });
      await logAudit(admin.id, 'VIDEO_UNPUBLISH_RETENTION', 'Video', id, { purchaseCount }, req.ip);
      return {
        ok: true,
        unpublishedInstead: true,
        message: 'Video has existing purchases; unpublished to preserve financial records.',
      };
    }

    const storage = await runtimeConfig.getStorageProvider();
    await prisma.video.delete({ where: { id } });
    await storage.deletePrefix(`originals/${id}`);
    await storage.deletePrefix(`hls/${id}`);
    await storage.deletePrefix(`thumbnails/${id}`);
    await logAudit(admin.id, 'VIDEO_DELETE', 'Video', id, {}, req.ip);

    return { ok: true, unpublishedInstead: false };
  });

  // --- Chunked Video Upload & Processing ---
  app.post('/api/v1/admin/uploads/initiate', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN', 'EDITOR']);
    if (!admin) return;

    const schema = z.object({
      videoId: z.string().min(1),
      filename: z.string().min(1).max(255),
      mimeType: z.string().max(120).optional().default(''),
      totalBytes: z.number().int().positive(),
    });
    const body = schema.parse(req.body);

    const maxBytes = Number(process.env.MAX_UPLOAD_SIZE_BYTES || 5 * 1024 * 1024 * 1024);
    if (body.totalBytes > maxBytes) {
      return reply.code(400).send({ error: { code: 'FILE_TOO_LARGE', message: 'Video exceeds maximum upload limit' } });
    }
    const normalizedMime = normalizeVideoMimeType(body.mimeType, body.filename);
    if (!normalizedMime) {
      return reply.code(400).send({
        error: { code: 'INVALID_FILE_TYPE', message: 'Unsupported video format. Use MP4, MOV, MKV, 3GP, or WebM.' },
      });
    }

    const video = await prisma.video.findUnique({ where: { id: body.videoId }, select: { id: true } });
    if (!video) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });
    }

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

  app.put('/api/v1/admin/uploads/:uploadId/chunk', { config: { rateLimit: false } }, async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN', 'EDITOR']);
    if (!admin) return;

    const { uploadId } = req.params as { uploadId: string };
    const { offset } = req.query as { offset?: string };
    const session = await prisma.uploadSession.findUnique({ where: { id: uploadId } });
    if (!session) {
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

  app.post('/api/v1/admin/uploads/:uploadId/complete', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN', 'EDITOR']);
    if (!admin) return;

    const { uploadId } = req.params as { uploadId: string };
    const session = await prisma.uploadSession.findUnique({ where: { id: uploadId } });
    if (!session) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Upload session not found' } });
    }

    const storage = await runtimeConfig.getStorageProvider();
    const tempFile = path.join(tmpdir(), 'ppv-uploads', `${uploadId}.part`);
    try {
      const info = await stat(tempFile);
      await storage.putFile(session.storageKey, tempFile, session.mimeType, true);
      await rm(tempFile, { force: true });

      await prisma.$transaction([
        prisma.uploadSession.update({
          where: { id: uploadId },
          data: { status: 'COMPLETED', receivedBytes: BigInt(info.size) },
        }),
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
          data: { status: 'PROCESSING', processingError: null },
        }),
      ]);
    } catch {
      // S3 / R2 presigned direct upload path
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
          data: { status: 'PROCESSING', processingError: null },
        }),
      ]);
    }

    await queue.enqueueVideoProcessing({
      videoId: session.videoId,
      originalStorageKey: session.storageKey,
    });

    await logAudit(admin.id, 'VIDEO_UPLOAD_COMPLETE', 'Video', session.videoId, { uploadId }, req.ip);

    return { ok: true, videoId: session.videoId, status: 'PROCESSING' };
  });

  app.post('/api/v1/admin/videos/:id/reprocess', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN', 'EDITOR']);
    if (!admin) return;

    const { id } = req.params as { id: string };
    const originalAsset = await prisma.videoAsset.findFirst({
      where: { videoId: id, type: 'ORIGINAL' },
      orderBy: { createdAt: 'desc' },
    });

    let originalStorageKey = originalAsset?.storageKey;

    if (!originalStorageKey) {
      const completedSession = await prisma.uploadSession.findFirst({
        where: { videoId: id, status: 'COMPLETED' },
        orderBy: { createdAt: 'desc' },
      });
      if (completedSession) {
        originalStorageKey = completedSession.storageKey;
        await prisma.videoAsset.create({
          data: {
            videoId: id,
            type: 'ORIGINAL',
            storageKey: completedSession.storageKey,
            mimeType: completedSession.mimeType,
            sizeBytes: completedSession.totalBytes,
            isPrivate: true,
          },
        });
      }
    }

    if (!originalStorageKey) {
      return reply.code(404).send({
        error: { code: 'ORIGINAL_NOT_FOUND', message: 'No original uploaded video found to reprocess.' },
      });
    }

    await prisma.video.update({
      where: { id },
      data: { status: 'PROCESSING', processingError: null },
    });

    await queue.enqueueVideoProcessing({
      videoId: id,
      originalStorageKey,
    });

    await logAudit(admin.id, 'VIDEO_REPROCESS', 'Video', id, {}, req.ip);
    return { ok: true, status: 'PROCESSING' };
  });

  // --- Thumbnail & Preview Upload ---
  app.post('/api/v1/admin/videos/:id/thumbnails', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN', 'EDITOR']);
    if (!admin) return;

    const { id } = req.params as { id: string };
    const video = await prisma.video.findUnique({ where: { id }, select: { id: true } });
    if (!video) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });
    }

    const file = await req.file();
    if (!file) {
      return reply.code(400).send({ error: { code: 'BAD_REQUEST', message: 'No file uploaded' } });
    }

    const storage = await runtimeConfig.getStorageProvider();
    const kind = ((req.query as { kind?: string }).kind || 'static').toLowerCase();
    const workDir = await mkdtemp(path.join(tmpdir(), `ppv-thumb-${id}-`));

    try {
      const rawPath = path.join(workDir, `input${path.extname(file.filename) || '.bin'}`);
      await pipeline(file.file, createWriteStream(rawPath));

      if (kind === 'animated') {
        const outPath = path.join(workDir, 'animated.webp');
        await optimizeAnimatedPreview(rawPath, outPath);
        const key = `thumbnails/${id}/animated-${Date.now()}.webp`;
        await storage.putFile(key, outPath, 'image/webp', false);
        await prisma.video.update({ where: { id }, data: { animatedThumbnailKey: key } });
        return { data: { animatedThumbnailUrl: storage.getPublicUrl(key) } };
      }

      if (kind === 'preview') {
        const key = `thumbnails/${id}/preview-${Date.now()}${path.extname(file.filename) || '.mp4'}`;
        await storage.putFile(key, rawPath, file.mimetype || 'video/mp4', false);
        await prisma.video.update({ where: { id }, data: { previewClipKey: key } });
        return { data: { previewClipUrl: storage.getPublicUrl(key) } };
      }

      if (!isAllowedImageUpload(file.mimetype, file.filename)) {
        return reply.code(400).send({ error: { code: 'INVALID_IMAGE', message: 'Unsupported image format' } });
      }

      const outPath = path.join(workDir, 'static.webp');
      try {
        await optimizeStaticImage(rawPath, outPath);
        const key = `thumbnails/${id}/static-${Date.now()}.webp`;
        await storage.putFile(key, outPath, 'image/webp', false);
        await prisma.video.update({ where: { id }, data: { staticThumbnailKey: key } });
        return { data: { staticThumbnailUrl: storage.getPublicUrl(key) } };
      } catch {
        const fallbackContentType = getImageFallbackContentType(file.filename, file.mimetype);
        if (!fallbackContentType) {
          return reply.code(400).send({
            error: { code: 'INVALID_IMAGE', message: 'Could not process image. Please use JPG, PNG, or WebP.' },
          });
        }
        const ext = path.extname(file.filename).toLowerCase() || '.jpg';
        const key = `thumbnails/${id}/static-${Date.now()}${ext}`;
        await storage.putFile(key, rawPath, fallbackContentType, false);
        await prisma.video.update({ where: { id }, data: { staticThumbnailKey: key } });
        return { data: { staticThumbnailUrl: storage.getPublicUrl(key) } };
      }
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  });

  // --- Categories ---
  app.get('/api/v1/admin/categories', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma);
    if (!admin) return;

    const categories = await prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { videos: true } } },
    });
    return { data: categories };
  });

  app.post('/api/v1/admin/categories', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;

    const body = createCategorySchema.parse(req.body);
    const cat = await prisma.category.create({
      data: {
        name: body.name,
        slug: slugify(body.slug || body.name),
        description: body.description,
        sortOrder: body.sortOrder,
      },
    });
    await logAudit(admin.id, 'CATEGORY_CREATE', 'Category', cat.id, { name: cat.name }, req.ip);
    return reply.code(201).send({ data: cat });
  });

  app.patch('/api/v1/admin/categories/:id', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;

    const { id } = req.params as { id: string };
    const body = updateCategorySchema.parse(req.body);
    const cat = await prisma.category.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.slug !== undefined ? { slug: slugify(body.slug) } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
      },
    });
    return { data: cat };
  });

  app.delete('/api/v1/admin/categories/:id', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;

    const { id } = req.params as { id: string };
    await prisma.category.delete({ where: { id } });
    return { ok: true };
  });

  // --- Transactions & Purchases ---
  app.get('/api/v1/admin/transactions', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma);
    if (!admin) return;

    const { page, limit } = paginationQuerySchema.parse(req.query);
    const [total, items] = await Promise.all([
      prisma.paymentTransaction.count(),
      prisma.paymentTransaction.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          purchase: {
            select: {
              reference: true,
              buyerPhone: true,
              video: { select: { title: true, slug: true } },
            },
          },
        },
      }),
    ]);

    return {
      data: items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  });

  app.get('/api/v1/admin/purchases', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma);
    if (!admin) return;

    const { page, limit } = paginationQuerySchema.parse(req.query);
    const [total, items] = await Promise.all([
      prisma.purchase.count(),
      prisma.purchase.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          video: { select: { id: true, title: true, slug: true } },
          entitlement: { select: { id: true, status: true, revokedAt: true } },
        },
      }),
    ]);

    return {
      data: items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  });

  app.post('/api/v1/admin/purchases/:id/revoke', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;

    const { id } = req.params as { id: string };
    const { reason } = (req.body ?? {}) as { reason?: string };

    const purchase = await prisma.purchase.findUnique({
      where: { id },
      include: { entitlement: true },
    });
    if (!purchase) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Purchase not found' } });
    }

    await prisma.$transaction(async (tx) => {
      await tx.purchase.update({ where: { id }, data: { status: 'REFUNDED' } });
      if (purchase.entitlement) {
        await tx.viewingEntitlement.update({
          where: { id: purchase.entitlement.id },
          data: {
            status: 'REVOKED',
            revokedReason: reason || 'Revoked by administrator',
            revokedAt: new Date(),
          },
        });
      }
    });

    await logAudit(admin.id, 'PURCHASE_REVOKE', 'Purchase', id, { reason }, req.ip);
    return { ok: true };
  });

  // --- Analytics ---
  app.get('/api/v1/admin/analytics', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma);
    if (!admin) return;

    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const [recentPurchases, recentViews] = await Promise.all([
      prisma.purchase.findMany({
        where: { status: 'PAID', paidAt: { gte: since } },
        select: { amountTzs: true, paidAt: true },
      }),
      prisma.videoView.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true },
      }),
    ]);

    const dailyMap = new Map<string, { date: string; revenueTzs: number; purchases: number; views: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      dailyMap.set(d, { date: d, revenueTzs: 0, purchases: 0, views: 0 });
    }

    for (const p of recentPurchases) {
      if (!p.paidAt) continue;
      const d = p.paidAt.toISOString().slice(0, 10);
      const entry = dailyMap.get(d);
      if (entry) {
        entry.revenueTzs += p.amountTzs;
        entry.purchases += 1;
      }
    }

    for (const v of recentViews) {
      const d = v.createdAt.toISOString().slice(0, 10);
      const entry = dailyMap.get(d);
      if (entry) {
        entry.views += 1;
      }
    }

    return { data: { daily: Array.from(dailyMap.values()) } };
  });

  // --- Settings (Secured & Encrypted Secrets) ---
  app.get('/api/v1/admin/settings', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;
    const data = await runtimeConfig.getAdminMaskedView();
    return { data };
  });

  app.patch('/api/v1/admin/settings', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;

    const body = updateSettingsSchema.parse(req.body);
    await runtimeConfig.saveSettings(body as Record<string, string | number | undefined>);

    const redactedKeys = Object.keys(body).map((k) => (SECRET_SETTING_KEYS.has(k) ? `${k}:[REDACTED]` : k));
    await logAudit(admin.id, 'SETTINGS_UPDATE', 'PlatformSetting', undefined, { updated: redactedKeys }, req.ip);
    return { ok: true };
  });

  app.post('/api/v1/admin/settings/test-storage', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;

    try {
      const storage = await runtimeConfig.getStorageProvider();
      const probeKey = `healthchecks/probe-${Date.now()}.txt`;
      await storage.putObject(probeKey, Buffer.from('r2-ok'), 'text/plain', true);
      const exists = await storage.exists(probeKey);
      await storage.deleteObject(probeKey);
      return { ok: exists, driver: storage.driverName };
    } catch (err) {
      return reply.code(400).send({
        error: {
          code: 'STORAGE_TEST_FAILED',
          message: err instanceof Error ? err.message : 'Storage connectivity test failed',
        },
      });
    }
  });

  // --- Admin Users (SUPER_ADMIN only) ---
  app.get('/api/v1/admin/admin-users', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;

    const users = await prisma.admin.findMany({
      orderBy: { createdAt: 'desc' },
      select: { id: true, email: true, name: true, role: true, isActive: true, lastLoginAt: true, createdAt: true },
    });
    return { data: users };
  });

  app.post('/api/v1/admin/admin-users', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN']);
    if (!admin) return;

    const body = createAdminUserSchema.parse(req.body);
    const created = await prisma.admin.create({
      data: {
        email: body.email.toLowerCase(),
        name: body.name,
        passwordHash: hashPassword(body.password),
        role: body.role,
      },
      select: { id: true, email: true, name: true, role: true, isActive: true, createdAt: true },
    });

    await logAudit(admin.id, 'ADMIN_USER_CREATE', 'Admin', created.id, { role: created.role }, req.ip);
    return reply.code(201).send({ data: created });
  });

  app.patch('/api/v1/admin/admin-users/:id', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN']);
    if (!admin) return;

    const { id } = req.params as { id: string };
    const schema = z.object({
      role: z.enum(['SUPER_ADMIN', 'ADMIN', 'EDITOR']).optional(),
      isActive: z.boolean().optional(),
    });
    const body = schema.parse(req.body);

    const updated = await prisma.admin.update({
      where: { id },
      data: body,
      select: { id: true, email: true, name: true, role: true, isActive: true },
    });
    await logAudit(admin.id, 'ADMIN_USER_UPDATE', 'Admin', id, body, req.ip);
    return { data: updated };
  });

  // --- Audit Logs ---
  app.get('/api/v1/admin/audit-logs', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;

    const { page, limit } = paginationQuerySchema.parse(req.query);
    const [total, items] = await Promise.all([
      prisma.adminAuditLog.count(),
      prisma.adminAuditLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { admin: { select: { name: true, email: true } } },
      }),
    ]);

    return {
      data: items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  });

  // --- SuperAdmin: Creator Platforms & Withdrawal Requests ---
  app.get('/api/v1/admin/platforms', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;

    const platforms = await prisma.platform.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        owner: { select: { id: true, name: true, email: true, phone: true } },
        _count: { select: { videos: true } },
      },
    });
    return { data: platforms };
  });

  app.patch('/api/v1/admin/platforms/:id', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;
    const { id } = req.params as { id: string };
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const updated = await prisma.platform.update({ where: { id }, data: { isActive } });
    await logAudit(admin.id, 'PLATFORM_STATUS_UPDATE', 'Platform', id, { isActive }, req.ip);
    return { data: updated };
  });

  app.get('/api/v1/admin/withdrawals', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;

    const items = await prisma.withdrawalRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        platform: { select: { id: true, name: true, slug: true } },
        creator: { select: { id: true, name: true, email: true } },
      },
    });
    return { data: items };
  });

  app.post('/api/v1/admin/withdrawals/:id/process', async (req, reply) => {
    const admin = await requireAdmin(req, reply, prisma, ['SUPER_ADMIN', 'ADMIN']);
    if (!admin) return;
    const { id } = req.params as { id: string };
    const body = z
      .object({
        action: z.enum(['APPROVE', 'MARK_PAID', 'REJECT']),
        adminNote: z.string().max(300).optional(),
        providerRef: z.string().max(120).optional(),
      })
      .parse(req.body);

    const existing = await prisma.withdrawalRequest.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Withdrawal not found' } });

    if (existing.status === 'PAID' || existing.status === 'REJECTED') {
      return reply.code(400).send({
        error: { code: 'ALREADY_FINALIZED', message: `Withdrawal is already ${existing.status}.` },
      });
    }

    const nextStatus =
      body.action === 'APPROVE' ? 'APPROVED' : body.action === 'MARK_PAID' ? 'PAID' : 'REJECTED';

    const updated = await prisma.withdrawalRequest.update({
      where: { id },
      data: {
        status: nextStatus,
        adminNote: body.adminNote ?? existing.adminNote,
        providerRef: body.providerRef ?? existing.providerRef,
        processedAt: nextStatus === 'PAID' || nextStatus === 'REJECTED' ? new Date() : existing.processedAt,
      },
    });

    await logAudit(admin.id, `WITHDRAWAL_${nextStatus}`, 'WithdrawalRequest', id, body, req.ip);
    return { data: updated };
  });
}

