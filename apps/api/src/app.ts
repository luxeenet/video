import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import type { PrismaClient } from '@ppv/database';
import type { PaymentProvider } from '@ppv/payment-providers';
import type { StorageProvider } from '@ppv/storage';
import { ZodError } from 'zod';
import type { VideoJobQueue } from './lib/queue.js';
import { RuntimeConfigService } from './lib/runtimeConfig.js';
import { registerAdminRoutes } from './routes/admin.js';
import { registerCreatorRoutes } from './routes/creator.js';
import { registerPaymentRoutes } from './routes/payments.js';
import { registerPublicRoutes } from './routes/public.js';
import { registerStreamingRoutes } from './routes/streaming.js';

export interface BuildAppOptions {
  prisma: PrismaClient;
  storage: StorageProvider;
  paymentProvider: PaymentProvider;
  queue: VideoJobQueue;
  playbackSecret: string;
  sessionSecret: string;
  corsOrigin?: string | string[] | boolean;
}

export async function buildApp(opts: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test',
    bodyLimit: 100 * 1024 * 1024,
  });

  await app.register(helmet, {
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  });

  await app.register(cors, {
    origin: opts.corsOrigin ?? (process.env.APP_URL || 'http://localhost:3000'),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await app.register(cookie, {
    secret: opts.sessionSecret,
  });

  await app.register(multipart, {
    limits: {
      fileSize: 50 * 1024 * 1024, // 50MB for thumbnails/previews; video uploads use chunked or presigned S3
    },
  });

  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
  });

  // Preserve raw body for SonicPesa HMAC webhook verification
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (req, body, done) => {
    (req as unknown as { rawBody?: Buffer }).rawBody = body as Buffer;
    try {
      const text = body.toString('utf8');
      done(null, text ? JSON.parse(text) : {});
    } catch (err) {
      done(err as Error, undefined);
    }
  });

  // Allow streaming binary chunks for video upload
  app.addContentTypeParser('application/octet-stream', (_req, payload, done) => {
    done(null, payload);
  });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request parameters',
          details: err.flatten(),
        },
      });
    }

    const statusCode = (err as { statusCode?: number }).statusCode ?? 500;
    if (statusCode >= 500) {
      app.log.error(err);
    }
    return reply.code(statusCode).send({
      error: {
        code: statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR',
        message: statusCode >= 500 ? 'An unexpected error occurred' : (err as Error).message,
      },
    });
  });

  const runtimeConfig = new RuntimeConfigService(
    opts.prisma,
    opts.sessionSecret,
    opts.storage,
    opts.paymentProvider
  );

  await registerPublicRoutes(app, {
    prisma: opts.prisma,
    runtimeConfig,
    queue: opts.queue,
  });

  await registerPaymentRoutes(app, {
    prisma: opts.prisma,
    runtimeConfig,
  });

  await registerStreamingRoutes(app, {
    prisma: opts.prisma,
    runtimeConfig,
    playbackSecret: opts.playbackSecret,
  });

  await registerAdminRoutes(app, {
    prisma: opts.prisma,
    runtimeConfig,
    queue: opts.queue,
  });

  await registerCreatorRoutes(app, {
    prisma: opts.prisma,
    runtimeConfig,
    queue: opts.queue,
  });

  return app;
}

