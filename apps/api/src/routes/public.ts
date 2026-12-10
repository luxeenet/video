import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@ppv/database';
import { paginationQuerySchema } from '@ppv/shared';
import { z } from 'zod';
import { mapVideoToSummaryDTO } from '../lib/mappers.js';
import { sha256Hex } from '../lib/security.js';
import { getAnonymousSessionIdIfPresent, getOrCreateAnonymousSession } from '../lib/session.js';
import type { VideoJobQueue } from '../lib/queue.js';
import type { RuntimeConfigService } from '../lib/runtimeConfig.js';

export interface PublicRouteDeps {
  prisma: PrismaClient;
  runtimeConfig: RuntimeConfigService;
  queue: VideoJobQueue;
}

export async function registerPublicRoutes(app: FastifyInstance, deps: PublicRouteDeps): Promise<void> {
  const { prisma, runtimeConfig, queue } = deps;

  app.get('/api/v1/health', async (_req, reply) => {
    let dbOk = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }
    const redisOk = await queue.ping();
    const storage = await runtimeConfig.getStorageProvider();
    const status = dbOk && redisOk ? 'ok' : 'degraded';
    return reply.code(dbOk ? 200 : 503).send({
      status,
      checks: {
        database: dbOk ? 'ok' : 'error',
        redis: redisOk ? 'ok' : 'error',
        storage: storage.driverName,
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/settings/public', async () => {
    const rows = await prisma.platformSetting.findMany();
    const map = new Map(rows.map((r) => [r.key, r.value]));
    return {
      brandName: map.get('brandName') || process.env.NEXT_PUBLIC_BRAND_NAME || 'KinoStream',
      brandTagline:
        map.get('brandTagline') ||
        process.env.NEXT_PUBLIC_BRAND_TAGLINE ||
        'Independent Cinema & Documentaries on Demand',
      supportEmail:
        map.get('supportEmail') || process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@kinostream.example',
      currency: 'TZS',
      showCreatorCtaOnHome: map.get('showCreatorCtaOnHome') !== 'false',
    };
  });

  app.get('/api/v1/categories', async () => {
    const categories = await prisma.category.findMany({
      where: { platformId: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: { videos: { where: { status: 'PUBLISHED', platformId: null } } },
        },
      },
    });
    return {
      data: categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        videoCount: c._count.videos,
      })),
    };
  });

  app.get('/api/v1/videos', async (req) => {
    const querySchema = paginationQuerySchema.extend({
      category: z.string().optional(),
      sort: z.enum(['recent', 'popular', 'featured', 'recommended']).default('recent'),
      accessType: z.enum(['FREE', 'PAID']).optional(),
    });
    const parsed = querySchema.parse(req.query);
    const { page, limit, category, sort, accessType } = parsed;

    const where = {
      status: 'PUBLISHED' as const,
      platformId: null,
      ...(category ? { category: { slug: category } } : {}),
      ...(accessType ? { accessType } : {}),
      ...(sort === 'featured' ? { isFeatured: true } : {}),
    };

    const orderBy =
      sort === 'popular'
        ? [{ isFeatured: 'desc' as const }, { viewCount: 'desc' as const }, { publishedAt: 'desc' as const }]
        : sort === 'recommended'
          ? [{ isFeatured: 'desc' as const }, { viewCount: 'desc' as const }, { publishedAt: 'desc' as const }]
          : [{ isFeatured: 'desc' as const }, { publishedAt: 'desc' as const }, { createdAt: 'desc' as const }];

    const [total, items] = await Promise.all([
      prisma.video.count({ where }),
      prisma.video.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: { category: { select: { id: true, name: true, slug: true } } },
      }),
    ]);

    const storage = await runtimeConfig.getStorageProvider();
    return {
      data: items.map((v) => mapVideoToSummaryDTO(v, storage)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  });

  app.get('/api/v1/videos/search', async (req) => {
    const searchSchema = paginationQuerySchema.extend({
      q: z.string().trim().default(''),
      category: z.string().optional(),
      accessType: z.enum(['FREE', 'PAID']).optional(),
    });
    const { q, category, accessType, page, limit } = searchSchema.parse(req.query);

    const where = {
      status: 'PUBLISHED' as const,
      platformId: null,
      ...(category ? { category: { slug: category } } : {}),
      ...(accessType ? { accessType } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' as const } },
              { description: { contains: q, mode: 'insensitive' as const } },
              { tags: { has: q.toLowerCase() } },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.video.count({ where }),
      prisma.video.findMany({
        where,
        orderBy: [{ viewCount: 'desc' }, { publishedAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: { category: { select: { id: true, name: true, slug: true } } },
      }),
    ]);

    const storage = await runtimeConfig.getStorageProvider();
    return {
      data: items.map((v) => mapVideoToSummaryDTO(v, storage)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  });

  app.get('/api/v1/videos/:slug', async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const video = await prisma.video.findFirst({
      where: { slug, status: 'PUBLISHED' },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        variants: { select: { resolution: true }, orderBy: { height: 'asc' } },
      },
    });

    if (!video) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });
    }

    let hasAccess = video.accessType === 'FREE';
    if (!hasAccess) {
      const anonSessionId = await getAnonymousSessionIdIfPresent(req, prisma);
      if (anonSessionId) {
        const ent = await prisma.viewingEntitlement.findFirst({
          where: {
            videoId: video.id,
            anonymousSessionId: anonSessionId,
            status: 'ACTIVE',
          },
          select: { id: true },
        });
        hasAccess = Boolean(ent);
      }
    }

    const storage = await runtimeConfig.getStorageProvider();
    return {
      data: {
        ...mapVideoToSummaryDTO(video, storage),
        hasAccess,
        availableResolutions: video.variants.map((v) => v.resolution),
      },
    };
  });

  app.get('/api/v1/videos/:id/related', async (req, reply) => {
    const { id } = req.params as { id: string };
    const target = await prisma.video.findUnique({
      where: { id },
      select: { id: true, platformId: true, categoryId: true, tags: true },
    });

    if (!target) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });
    }

    const scopePlatformId = target.platformId ?? null;

    const manualRelations = await prisma.videoRelation.findMany({
      where: { sourceVideoId: id, relatedVideo: { status: 'PUBLISHED', platformId: scopePlatformId } },
      orderBy: { sortOrder: 'asc' },
      take: 6,
      include: {
        relatedVideo: {
          include: { category: { select: { id: true, name: true, slug: true } } },
        },
      },
    });

    const selected = manualRelations.map((r) => r.relatedVideo);
    const excludeIds = new Set([id, ...selected.map((v) => v.id)]);

    if (selected.length < 6) {
      const fallback = await prisma.video.findMany({
        where: {
          status: 'PUBLISHED',
          platformId: scopePlatformId,
          id: { notIn: Array.from(excludeIds) },
          ...(target.categoryId ? { categoryId: target.categoryId } : {}),
        },
        orderBy: [{ viewCount: 'desc' }, { publishedAt: 'desc' }],
        take: 6 - selected.length,
        include: { category: { select: { id: true, name: true, slug: true } } },
      });
      selected.push(...fallback);
    }

    const storage = await runtimeConfig.getStorageProvider();
    return {
      data: selected.map((v) => mapVideoToSummaryDTO(v, storage)),
    };
  });

  app.post('/api/v1/videos/:id/view', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const video = await prisma.video.findFirst({
      where: { id, status: 'PUBLISHED' },
      select: { id: true },
    });
    if (!video) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });
    }

    const session = await getOrCreateAnonymousSession(req, reply, prisma);
    const ipHash = req.ip ? sha256Hex(req.ip) : null;

    await prisma.$transaction([
      prisma.videoView.create({
        data: {
          videoId: id,
          anonymousSessionId: session.id,
          ipHash,
        },
      }),
      prisma.video.update({
        where: { id },
        data: { viewCount: { increment: 1 } },
      }),
    ]);

    return { ok: true };
  });

  // --- Public Creator Platforms (Marketplace & Storefronts) ---
  app.get('/api/v1/platforms', async () => {
    const platforms = await prisma.platform.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
      take: 24,
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        templateId: true,
        createdAt: true,
        _count: { select: { videos: { where: { status: 'PUBLISHED' } } } },
      },
    });
    return {
      data: platforms.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        templateId: p.templateId,
        videoCount: p._count.videos,
      })),
    };
  });

  app.get('/api/v1/platforms/:slug', async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const querySchema = paginationQuerySchema.extend({
      category: z.string().optional(),
      q: z.string().trim().optional(),
    });
    const { page, limit, category, q } = querySchema.parse(req.query);

    const platform = await prisma.platform.findFirst({
      where: { slug: { equals: slug, mode: 'insensitive' }, isActive: true },
      include: {
        categories: {
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          include: { _count: { select: { videos: { where: { status: 'PUBLISHED' } } } } },
        },
      },
    });

    if (!platform) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Platform not found' } });
    }

    const where = {
      platformId: platform.id,
      status: 'PUBLISHED' as const,
      ...(category ? { category: { slug: category } } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' as const } },
              { description: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.video.count({ where }),
      prisma.video.findMany({
        where,
        orderBy: [{ isFeatured: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: { category: { select: { id: true, name: true, slug: true } } },
      }),
    ]);

    const storage = await runtimeConfig.getStorageProvider();
    return {
      data: {
        platform: {
          id: platform.id,
          name: platform.name,
          slug: platform.slug,
          description: platform.description,
          templateId: platform.templateId,
        },
        categories: platform.categories.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          videoCount: c._count.videos,
        })),
        videos: items.map((v) => mapVideoToSummaryDTO(v, storage)),
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      },
    };
  });
}

