import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@ppv/database';
import { MockPaymentAdapter } from '@ppv/payment-providers';
import {
  createPurchaseSchema,
  initiateSonicPesaSchema,
  maskPhone,
  normalizeTzPhone,
  recoverAccessSchema,
} from '@ppv/shared';
import { generatePurchaseReference, sha256Hex } from '../lib/security.js';
import { getOrCreateAnonymousSession } from '../lib/session.js';
import { settlePurchaseAtomically } from '../lib/settlement.js';
import type { RuntimeConfigService } from '../lib/runtimeConfig.js';

export interface PaymentRouteDeps {
  prisma: PrismaClient;
  runtimeConfig: RuntimeConfigService;
}

export async function registerPaymentRoutes(app: FastifyInstance, deps: PaymentRouteDeps): Promise<void> {
  const { prisma, runtimeConfig } = deps;

  app.post(
    '/api/v1/purchases',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const body = createPurchaseSchema.parse(req.body);
      const normalizedPhone = normalizeTzPhone(body.buyerPhone);
      if (!normalizedPhone) {
        return reply.code(400).send({
          error: {
            code: 'INVALID_PHONE',
            message: 'Enter a valid Tanzanian mobile number (e.g. 07XXXXXXXX or 2557XXXXXXXX).',
          },
        });
      }

      const video = await prisma.video.findFirst({
        where: { id: body.videoId, status: 'PUBLISHED' },
        select: { id: true, title: true, slug: true, accessType: true, priceTzs: true, currency: true },
      });

      if (!video) {
        return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Video not found' } });
      }
      if (video.accessType !== 'PAID' || video.priceTzs <= 0) {
        return reply.code(400).send({
          error: { code: 'VIDEO_IS_FREE', message: 'This video is free to watch and does not require purchase.' },
        });
      }

      const session = await getOrCreateAnonymousSession(req, reply, prisma);

      // Check if this anonymous session already has an active entitlement for this video
      const existingEnt = await prisma.viewingEntitlement.findFirst({
        where: {
          videoId: video.id,
          anonymousSessionId: session.id,
          status: 'ACTIVE',
        },
        include: { purchase: { select: { reference: true } } },
      });

      if (existingEnt) {
        return reply.code(200).send({
          data: {
            alreadyUnlocked: true,
            reference: existingEnt.purchase.reference,
            videoId: video.id,
            videoSlug: video.slug,
          },
        });
      }

      const paymentProvider = await runtimeConfig.getPaymentProvider();
      const reference = generatePurchaseReference();
      const purchase = await prisma.purchase.create({
        data: {
          reference,
          videoId: video.id,
          anonymousSessionId: session.id,
          amountTzs: video.priceTzs,
          currency: 'TZS',
          status: 'INITIATED',
          buyerName: body.buyerName || 'Anonymous Viewer',
          buyerEmail: body.buyerEmail || 'viewer@anonymous.local',
          buyerPhone: normalizedPhone,
          providerName: paymentProvider.name,
        },
      });

      return reply.code(201).send({
        data: {
          alreadyUnlocked: false,
          reference: purchase.reference,
          videoId: video.id,
          videoTitle: video.title,
          videoSlug: video.slug,
          amountTzs: purchase.amountTzs,
          currency: purchase.currency,
          status: purchase.status,
          buyerPhoneMasked: maskPhone(purchase.buyerPhone),
        },
      });
    }
  );

  app.get('/api/v1/purchases/:reference', async (req, reply) => {
    const { reference } = req.params as { reference: string };
    const purchase = await prisma.purchase.findUnique({
      where: { reference },
      include: {
        video: {
          select: {
            id: true,
            title: true,
            slug: true,
            staticThumbnailKey: true,
            platform: { select: { id: true, name: true, slug: true, templateId: true } },
          },
        },
        entitlement: { select: { id: true, status: true } },
      },
    });

    if (!purchase) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Purchase not found' } });
    }

    return {
      data: {
        reference: purchase.reference,
        videoId: purchase.videoId,
        videoTitle: purchase.video.title,
        videoSlug: purchase.video.slug,
        amountTzs: purchase.amountTzs,
        currency: purchase.currency,
        status: purchase.status,
        buyerPhoneMasked: maskPhone(purchase.buyerPhone),
        hasActiveEntitlement: purchase.entitlement?.status === 'ACTIVE',
        paidAt: purchase.paidAt ? purchase.paidAt.toISOString() : null,
        createdAt: purchase.createdAt.toISOString(),
        platform: purchase.video.platform ?? null,
      },
    };
  });

  const handleInitiatePayment = async (req: import('fastify').FastifyRequest, reply: import('fastify').FastifyReply) => {
      const body = initiateSonicPesaSchema.parse(req.body);
      const purchase = await prisma.purchase.findUnique({
        where: { reference: body.purchaseReference },
      });

      if (!purchase) {
        return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Purchase not found' } });
      }
      if (purchase.status === 'PAID') {
        return reply.code(400).send({ error: { code: 'ALREADY_PAID', message: 'Purchase is already paid' } });
      }
      if (purchase.status === 'REFUNDED') {
        return reply.code(400).send({ error: { code: 'REFUNDED', message: 'Purchase has been refunded' } });
      }

      const phone = body.buyerPhone ? normalizeTzPhone(body.buyerPhone) : purchase.buyerPhone;
      if (!phone) {
        return reply.code(400).send({ error: { code: 'INVALID_PHONE', message: 'Valid Tanzanian phone required' } });
      }

      const paymentProvider = await runtimeConfig.getPaymentProvider();
      const orderResult = await paymentProvider.createOrder({
        purchaseReference: purchase.reference,
        buyerName: body.buyerName || purchase.buyerName || 'Anonymous Viewer',
        buyerEmail: body.buyerEmail || purchase.buyerEmail || 'viewer@anonymous.local',
        buyerPhone: phone,
        amountTzs: purchase.amountTzs,
        currency: 'TZS',
      });

      await prisma.$transaction([
        prisma.purchase.update({
          where: { id: purchase.id },
          data: {
            status: 'PENDING',
            buyerPhone: phone,
            providerName: orderResult.providerName,
            providerOrderId: orderResult.providerOrderId,
          },
        }),
        prisma.paymentTransaction.create({
          data: {
            purchaseId: purchase.id,
            provider: orderResult.providerName,
            providerOrderId: orderResult.providerOrderId,
            amountTzs: purchase.amountTzs,
            currency: 'TZS',
            status: orderResult.status,
            rawRequest: orderResult.rawRequest as object,
            rawResponse: orderResult.rawResponse as object,
          },
        }),
      ]);

      return {
        data: {
          reference: purchase.reference,
          providerOrderId: orderResult.providerOrderId,
          status: orderResult.status,
          message: orderResult.message,
        },
      };
    };

  app.post(
    '/api/v1/payments/initiate',
    { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } },
    handleInitiatePayment
  );

  app.post(
    '/api/v1/payments/sonicpesa/initiate',
    { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } },
    handleInitiatePayment
  );

  app.post('/api/v1/webhooks/sonicpesa', async (req, reply) => {
    const paymentProvider = await runtimeConfig.getPaymentProvider();
    const rawBody = (req as unknown as { rawBody?: Buffer }).rawBody ?? JSON.stringify(req.body ?? {});
    const signature =
      (req.headers['x-sonicpesa-signature'] as string | undefined) ||
      (req.headers['x-signature'] as string | undefined);

    const signatureValid = paymentProvider.verifyWebhookSignature(rawBody, signature);
    const parsed = paymentProvider.parseWebhookPayload(req.body);

    const webhookLog = await prisma.paymentWebhook.create({
      data: {
        provider: paymentProvider.name,
        event: parsed.event,
        providerOrderId: parsed.providerOrderId || null,
        signature: signature || null,
        signatureValid,
        payload: (req.body ?? {}) as object,
        processed: false,
      },
    });

    if (!signatureValid) {
      await prisma.paymentWebhook.update({
        where: { id: webhookLog.id },
        data: { processingError: 'Invalid webhook signature' },
      });
      return reply.code(401).send({ error: { code: 'INVALID_SIGNATURE', message: 'Invalid webhook signature' } });
    }

    const purchase = await prisma.purchase.findUnique({
      where: { providerOrderId: parsed.providerOrderId },
    });

    if (!purchase) {
      await prisma.paymentWebhook.update({
        where: { id: webhookLog.id },
        data: { processingError: 'Purchase not found for providerOrderId' },
      });
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
    }

    try {
      if (parsed.status === 'PAID') {
        await settlePurchaseAtomically(prisma, {
          purchaseId: purchase.id,
          providerName: paymentProvider.name,
          providerOrderId: parsed.providerOrderId,
          providerTransId: parsed.providerTransId,
          amountTzs: parsed.amountTzs,
          currency: parsed.currency,
          rawPayload: req.body,
        });
      } else if (parsed.status === 'FAILED' || parsed.status === 'CANCELLED' || parsed.status === 'EXPIRED') {
        if (purchase.status !== 'PAID' && purchase.status !== 'REFUNDED') {
          await prisma.purchase.update({
            where: { id: purchase.id },
            data: { status: parsed.status },
          });
        }
      }

      await prisma.paymentWebhook.update({
        where: { id: webhookLog.id },
        data: { processed: true },
      });

      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Webhook processing failed';
      await prisma.paymentWebhook.update({
        where: { id: webhookLog.id },
        data: { processingError: msg },
      });
      return reply.code(400).send({ error: { code: 'WEBHOOK_ERROR', message: msg } });
    }
  });

  app.get('/api/v1/payments/:reference/status', async (req, reply) => {
    const { reference } = req.params as { reference: string };
    const purchase = await prisma.purchase.findUnique({
      where: { reference },
      include: { entitlement: true, video: { select: { slug: true } } },
    });

    if (!purchase) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Purchase not found' } });
    }

    if (purchase.status === 'PENDING' && purchase.providerOrderId) {
      try {
        const paymentProvider = await runtimeConfig.getPaymentProvider();
        const remote = await paymentProvider.checkOrderStatus(purchase.providerOrderId);
        if (remote.status === 'PAID') {
          await settlePurchaseAtomically(prisma, {
            purchaseId: purchase.id,
            providerName: paymentProvider.name,
            providerOrderId: purchase.providerOrderId,
            providerTransId: remote.providerTransId,
            amountTzs: remote.amountTzs ?? purchase.amountTzs,
            currency: remote.currency ?? purchase.currency,
            rawPayload: remote.rawResponse,
          });
        } else if (remote.status === 'FAILED' || remote.status === 'CANCELLED' || remote.status === 'EXPIRED') {
          await prisma.purchase.update({
            where: { id: purchase.id },
            data: { status: remote.status },
          });
        }
      } catch {
        // Keep current DB status if provider poll temporarily fails
      }
    }

    const updated = await prisma.purchase.findUnique({
      where: { reference },
      include: { entitlement: true, video: { select: { slug: true } } },
    });

    return {
      data: {
        reference: updated!.reference,
        status: updated!.status,
        videoSlug: updated!.video.slug,
        hasActiveEntitlement: updated!.entitlement?.status === 'ACTIVE',
      },
    };
  });

  // Dev/Test only mock simulation endpoint (disabled in production or live sonicpesa mode)
  if (process.env.NODE_ENV !== 'production') {
    app.post('/api/v1/payments/mock/simulate', async (req, reply) => {
      const paymentProvider = await runtimeConfig.getPaymentProvider();
      if (!(paymentProvider instanceof MockPaymentAdapter)) {
        return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Mock simulation disabled in live mode' } });
      }
      const { reference, status } = (req.body ?? {}) as { reference?: string; status?: string };
      if (!reference || !status) {
        return reply.code(400).send({ error: { code: 'BAD_REQUEST', message: 'reference and status required' } });
      }
      const purchase = await prisma.purchase.findUnique({ where: { reference } });
      if (!purchase || !purchase.providerOrderId) {
        return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Pending purchase order not found' } });
      }
      paymentProvider.setMockOrderStatus(purchase.providerOrderId, status);
      if (status.toUpperCase() === 'SUCCESS') {
        await settlePurchaseAtomically(prisma, {
          purchaseId: purchase.id,
          providerName: paymentProvider.name,
          providerOrderId: purchase.providerOrderId,
          providerTransId: `MOCK_${Date.now()}`,
          amountTzs: purchase.amountTzs,
          currency: purchase.currency,
        });
      } else {
        const mapped = status.toUpperCase() === 'CANCELLED' ? 'CANCELLED' : 'FAILED';
        await prisma.purchase.update({ where: { id: purchase.id }, data: { status: mapped } });
      }
      return { ok: true, reference, status };
    });
  }

  app.post(
    '/api/v1/access/recover',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const body = recoverAccessSchema.parse(req.body);
      const phone = normalizeTzPhone(body.buyerPhone);
      if (!phone) {
        return reply.code(400).send({
          error: { code: 'INVALID_PHONE', message: 'Enter a valid Tanzanian mobile number.' },
        });
      }

      const purchase = await prisma.purchase.findUnique({
        where: { reference: body.reference },
        include: {
          entitlement: true,
          video: { select: { id: true, slug: true, title: true } },
        },
      });

      // Generic error so arbitrary references are never enumerated
      if (!purchase || purchase.buyerPhone !== phone || purchase.status !== 'PAID' || !purchase.entitlement) {
        return reply.code(404).send({
          error: {
            code: 'RECOVERY_NOT_FOUND',
            message: 'No matching paid purchase was found for the provided reference and phone number.',
          },
        });
      }

      if (purchase.entitlement.status !== 'ACTIVE') {
        return reply.code(403).send({
          error: {
            code: 'ACCESS_REVOKED',
            message: 'Access for this purchase is no longer active.',
          },
        });
      }

      const session = await getOrCreateAnonymousSession(req, reply, prisma);

      // Re-bind entitlement to current anonymous session and rotate private access token
      const { generateRandomToken } = await import('../lib/security.js');
      const rawToken = generateRandomToken(32);

      await prisma.viewingEntitlement.update({
        where: { id: purchase.entitlement.id },
        data: {
          anonymousSessionId: session.id,
          accessTokenHash: sha256Hex(rawToken),
        },
      });

      return {
        data: {
          videoId: purchase.video.id,
          videoSlug: purchase.video.slug,
          videoTitle: purchase.video.title,
          accessToken: rawToken,
          accessUrl: `/access/${rawToken}`,
        },
      };
    }
  );

  app.get('/api/v1/access/token/:token', async (req, reply) => {
    const { token } = req.params as { token: string };
    if (!token || token.length < 32) {
      return reply.code(404).send({ error: { code: 'INVALID_TOKEN', message: 'Invalid access link' } });
    }

    const entitlement = await prisma.viewingEntitlement.findUnique({
      where: { accessTokenHash: sha256Hex(token) },
      include: {
        video: {
          select: { id: true, title: true, slug: true, description: true, durationSeconds: true, status: true },
        },
        purchase: { select: { reference: true, amountTzs: true, paidAt: true } },
      },
    });

    if (!entitlement || entitlement.status !== 'ACTIVE' || entitlement.video.status !== 'PUBLISHED') {
      return reply.code(404).send({ error: { code: 'ACCESS_UNAVAILABLE', message: 'Access link is invalid or revoked' } });
    }

    const session = await getOrCreateAnonymousSession(req, reply, prisma);
    if (entitlement.anonymousSessionId !== session.id) {
      await prisma.viewingEntitlement.update({
        where: { id: entitlement.id },
        data: { anonymousSessionId: session.id },
      });
    }

    return {
      data: {
        videoId: entitlement.video.id,
        videoSlug: entitlement.video.slug,
        videoTitle: entitlement.video.title,
        purchaseReference: entitlement.purchase.reference,
      },
    };
  });
}

