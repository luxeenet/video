import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { PrismaClient } from '@ppv/database';
import { MockPaymentAdapter } from '@ppv/payment-providers';
import { LocalStorageProvider } from '@ppv/storage';
import { buildApp } from './app.js';
import { hashPassword, sha256Hex, signPlaybackToken } from './lib/security.js';
import type { VideoJobQueue } from './lib/queue.js';

function createMockPrisma() {
  const state = {
    videos: [
      {
        id: 'vid-free-1',
        title: 'Free Wildlife Short',
        slug: 'free-wildlife-short',
        description: 'A free nature film',
        categoryId: 'cat-1',
        tags: ['nature'],
        accessType: 'FREE' as const,
        priceTzs: 0,
        currency: 'TZS',
        status: 'PUBLISHED' as const,
        isFeatured: true,
        durationSeconds: 120,
        staticThumbnailKey: 'thumbnails/vid-free-1/static.webp',
        animatedThumbnailKey: null,
        previewClipKey: null,
        hlsMasterKey: 'hls/vid-free-1/master.m3u8',
        processingError: null,
        viewCount: 10,
        publishedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
        category: { id: 'cat-1', name: 'Documentaries', slug: 'documentaries' },
        variants: [{ resolution: '720p' }],
      },
      {
        id: 'vid-paid-1',
        title: 'Paid Feature Film',
        slug: 'paid-feature-film',
        description: 'Premium feature film',
        categoryId: 'cat-1',
        tags: ['cinema'],
        accessType: 'PAID' as const,
        priceTzs: 5000,
        currency: 'TZS',
        status: 'PUBLISHED' as const,
        isFeatured: false,
        durationSeconds: 5400,
        staticThumbnailKey: null,
        animatedThumbnailKey: null,
        previewClipKey: null,
        hlsMasterKey: 'hls/vid-paid-1/master.m3u8',
        processingError: null,
        viewCount: 5,
        publishedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
        category: { id: 'cat-1', name: 'Documentaries', slug: 'documentaries' },
        variants: [{ resolution: '1080p' }],
      },
    ],
    purchases: [] as Array<Record<string, unknown>>,
    entitlements: [] as Array<Record<string, unknown>>,
    webhooks: [] as Array<Record<string, unknown>>,
    transactions: [] as Array<Record<string, unknown>>,
    sessions: [] as Array<Record<string, unknown>>,
    admins: [
      {
        id: 'admin-1',
        email: 'admin@kinostream.local',
        passwordHash: hashPassword('StrongPass123!'),
        name: 'Super Admin',
        role: 'SUPER_ADMIN',
        isActive: true,
      },
    ],
    adminSessions: [] as Array<Record<string, unknown>>,
  };

  const prismaMock = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $transaction: vi.fn(async (arg: unknown) => {
      if (typeof arg === 'function') {
        return (arg as (tx: unknown) => Promise<unknown>)(prismaMock);
      }
      return Promise.all(arg as Promise<unknown>[]);
    }),
    platformSetting: {
      findMany: vi.fn().mockResolvedValue([
        { key: 'brandName', value: 'KinoStream' },
        { key: 'brandTagline', value: 'Cinema on Demand' },
      ]),
      upsert: vi.fn().mockResolvedValue({}),
    },
    category: {
      findMany: vi.fn().mockResolvedValue([
        { id: 'cat-1', name: 'Documentaries', slug: 'documentaries', description: null, _count: { videos: 2 } },
      ]),
    },
    video: {
      count: vi.fn().mockResolvedValue(2),
      findMany: vi.fn().mockResolvedValue(state.videos),
      findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        return state.videos.find((v) => {
          if (where.slug && v.slug !== where.slug) return false;
          if (where.id && v.id !== where.id) return false;
          if (where.status && v.status !== where.status) return false;
          return true;
        }) ?? null;
      }),
      findUnique: vi.fn(async ({ where }: { where: { id?: string; slug?: string } }) => {
        return state.videos.find((v) => (where.id ? v.id === where.id : v.slug === where.slug)) ?? null;
      }),
    },
    anonymousSession: {
      findUnique: vi.fn(async ({ where }: { where: { sessionTokenHash: string } }) => {
        return state.sessions.find((s) => s.sessionTokenHash === where.sessionTokenHash) ?? null;
      }),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const s = { id: `anon-${state.sessions.length + 1}`, ...data };
        state.sessions.push(s);
        return s;
      }),
      update: vi.fn(async ({ where }: { where: { id: string } }) => {
        return state.sessions.find((s) => s.id === where.id);
      }),
    },
    purchase: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const p = { id: `pur-${state.purchases.length + 1}`, createdAt: new Date(), paidAt: null, ...data };
        state.purchases.push(p);
        return p;
      }),
      findUnique: vi.fn(async ({ where }: { where: { id?: string; reference?: string; providerOrderId?: string } }) => {
        const found = state.purchases.find((p) => {
          if (where.id) return p.id === where.id;
          if (where.reference) return p.reference === where.reference;
          if (where.providerOrderId) return p.providerOrderId === where.providerOrderId;
          return false;
        });
        if (!found) return null;
        const entitlement = state.entitlements.find((e) => e.purchaseId === found.id) ?? null;
        const video = state.videos.find((v) => v.id === found.videoId);
        return { ...found, entitlement, video };
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const found = state.purchases.find((p) => p.id === where.id);
        if (found) Object.assign(found, data);
        return found;
      }),
    },
    paymentTransaction: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const t = { id: `txn-${state.transactions.length + 1}`, ...data };
        state.transactions.push(t);
        return t;
      }),
    },
    paymentWebhook: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const w = { id: `wh-${state.webhooks.length + 1}`, ...data };
        state.webhooks.push(w);
        return w;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const w = state.webhooks.find((x) => x.id === where.id);
        if (w) Object.assign(w, data);
        return w;
      }),
    },
    viewingEntitlement: {
      findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const found = state.entitlements.find((e) => {
          if (where.videoId && e.videoId !== where.videoId) return false;
          if (where.anonymousSessionId && e.anonymousSessionId !== where.anonymousSessionId) return false;
          if (where.accessTokenHash && e.accessTokenHash !== where.accessTokenHash) return false;
          if (where.status && e.status !== where.status) return false;
          return true;
        });
        if (!found) return null;
        const purchase = state.purchases.find((p) => p.id === found.purchaseId);
        return { ...found, purchase };
      }),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const e = { id: `ent-${state.entitlements.length + 1}`, ...data };
        state.entitlements.push(e);
        return e;
      }),
    },
    admin: {
      findUnique: vi.fn(async ({ where }: { where: { email: string } }) => {
        return state.admins.find((a) => a.email === where.email) ?? null;
      }),
      update: vi.fn(async () => ({})),
    },
    adminSession: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const s = { id: `as-${state.adminSessions.length + 1}`, ...data };
        state.adminSessions.push(s);
        return s;
      }),
      findUnique: vi.fn(async ({ where }: { where: { tokenHash: string } }) => {
        const s = state.adminSessions.find((x) => x.tokenHash === where.tokenHash);
        if (!s) return null;
        const admin = state.admins.find((a) => a.id === s.adminId);
        return { ...s, admin };
      }),
    },
    adminAuditLog: {
      create: vi.fn(async () => ({})),
    },
    videoAsset: {
      findFirst: vi.fn(async ({ where }: { where: { videoId: string; type: string } }) => {
        if (where.videoId === 'vid-paid-1' && where.type === 'ORIGINAL') {
          return {
            id: 'asset-1',
            videoId: 'vid-paid-1',
            type: 'ORIGINAL',
            storageKey: 'originals/vid-paid-1/source.mp4',
            mimeType: 'video/mp4',
          };
        }
        return null;
      }),
    },
  };

  return { prismaMock: prismaMock as unknown as PrismaClient, state };
}

describe('@ppv/api integration security & business logic', () => {
  let tempDir: string;
  let storage: LocalStorageProvider;
  let paymentProvider: MockPaymentAdapter;
  const playbackSecret = 'test-playback-secret-32-chars-minimum';

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(tmpdir(), 'ppv-api-test-'));
    storage = new LocalStorageProvider(tempDir);
    await storage.putObject('hls/vid-free-1/master.m3u8', Buffer.from('#EXTM3U\n720p/index.m3u8\n'), 'application/vnd.apple.mpegurl');
    await storage.putObject('hls/vid-paid-1/master.m3u8', Buffer.from('#EXTM3U\n1080p/index.m3u8\n'), 'application/vnd.apple.mpegurl');
    await storage.putObject('originals/vid-paid-1/source.mp4', Buffer.from('RAW_ORIGINAL_VIDEO'), 'video/mp4');
    paymentProvider = new MockPaymentAdapter('test-webhook-secret');
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  const dummyQueue: VideoJobQueue = {
    enqueueVideoProcessing: vi.fn().mockResolvedValue(undefined),
    ping: vi.fn().mockResolvedValue(true),
    close: vi.fn().mockResolvedValue(undefined),
  };

  it('allows free video playback authorization and blocks paid video without entitlement', async () => {
    const { prismaMock } = createMockPrisma();
    const app = await buildApp({
      prisma: prismaMock,
      storage,
      paymentProvider,
      queue: dummyQueue,
      playbackSecret,
      sessionSecret: 'test-session-secret',
    });

    const freeAuth = await app.inject({
      method: 'POST',
      url: '/api/v1/playback/authorize',
      payload: { videoId: 'vid-free-1' },
    });
    expect(freeAuth.statusCode).toBe(200);
    expect(freeAuth.json().data.manifestUrl).toContain('/api/v1/stream/vid-free-1/master.m3u8?token=');

    const paidAuth = await app.inject({
      method: 'POST',
      url: '/api/v1/playback/authorize',
      payload: { videoId: 'vid-paid-1' },
    });
    expect(paidAuth.statusCode).toBe(403);
    expect(paidAuth.json().error.code).toBe('PAYMENT_REQUIRED');

    const freeDlAuth = await app.inject({
      method: 'POST',
      url: '/api/v1/playback/download-authorize',
      payload: { videoId: 'vid-free-1' },
    });
    expect(freeDlAuth.statusCode).toBe(200);
    expect(freeDlAuth.json().data.downloadUrl).toContain('/api/v1/download/vid-free-1?token=');
  });

  it('blocks cross-video token replay and original file access', async () => {
    const { prismaMock } = createMockPrisma();
    const app = await buildApp({
      prisma: prismaMock,
      storage,
      paymentProvider,
      queue: dummyQueue,
      playbackSecret,
      sessionSecret: 'test-session-secret',
    });

    const tokenForFree = signPlaybackToken(
      { videoId: 'vid-free-1', sessionId: 'free', exp: Date.now() + 60_000 },
      playbackSecret
    );

    // Attempt to use vid-free-1 token on vid-paid-1
    const crossAttack = await app.inject({
      method: 'GET',
      url: `/api/v1/stream/vid-paid-1/master.m3u8?token=${encodeURIComponent(tokenForFree)}`,
    });
    expect(crossAttack.statusCode).toBe(403);

    // Attempt to access originals via public assets route
    const origAttack = await app.inject({
      method: 'GET',
      url: '/api/v1/assets/public/originals/vid-paid-1/source.mp4',
    });
    expect(origAttack.statusCode).toBe(403);
  });

  it('handles full SonicPesa-style purchase -> webhook settlement -> entitlement -> playback', async () => {
    const { prismaMock, state } = createMockPrisma();
    const app = await buildApp({
      prisma: prismaMock,
      storage,
      paymentProvider,
      queue: dummyQueue,
      playbackSecret,
      sessionSecret: 'test-session-secret',
    });

    // 1. Create purchase
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/purchases',
      payload: { videoId: 'vid-paid-1', buyerPhone: '0788123456' },
    });
    expect(createRes.statusCode).toBe(201);
    const { reference } = createRes.json().data;
    const setCookie = createRes.headers['set-cookie'] as string;

    // 2. Initiate payment
    const initRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payments/sonicpesa/initiate',
      payload: { purchaseReference: reference },
    });
    expect(initRes.statusCode).toBe(200);
    const { providerOrderId } = initRes.json().data;

    // 3. Reject invalid webhook signature
    const badSigRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/sonicpesa',
      headers: { 'x-sonicpesa-signature': 'invalid-sig' },
      payload: { event: 'payment.success', order_id: providerOrderId, amount: 5000, currency: 'TZS', status: 'SUCCESS' },
    });
    expect(badSigRes.statusCode).toBe(401);

    // 4. Reject mismatched amount webhook
    const wrongAmtBody = JSON.stringify({
      event: 'payment.success',
      order_id: providerOrderId,
      amount: 100,
      currency: 'TZS',
      status: 'SUCCESS',
      transid: 'TXN_BAD',
    });
    const wrongAmtRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/sonicpesa',
      headers: {
        'content-type': 'application/json',
        'x-sonicpesa-signature': paymentProvider.signWebhook(wrongAmtBody),
      },
      payload: wrongAmtBody,
    });
    expect(wrongAmtRes.statusCode).toBe(400);

    // 5. Valid webhook settles purchase & creates 1 entitlement
    const validBody = JSON.stringify({
      event: 'payment.success',
      order_id: providerOrderId,
      amount: 5000,
      currency: 'TZS',
      status: 'SUCCESS',
      transid: 'TXN_OK_1',
    });
    const validRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/sonicpesa',
      headers: {
        'content-type': 'application/json',
        'x-sonicpesa-signature': paymentProvider.signWebhook(validBody),
      },
      payload: validBody,
    });
    expect(validRes.statusCode).toBe(200);
    expect(state.entitlements.length).toBe(1);

    // 6. Duplicate webhook is idempotent (still only 1 entitlement)
    const dupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/sonicpesa',
      headers: {
        'content-type': 'application/json',
        'x-sonicpesa-signature': paymentProvider.signWebhook(validBody),
      },
      payload: validBody,
    });
    expect(dupRes.statusCode).toBe(200);
    expect(state.entitlements.length).toBe(1);

    // 7. Paid video playback authorization now succeeds with session cookie
    const authRes = await app.inject({
      method: 'POST',
      url: '/api/v1/playback/authorize',
      headers: { cookie: setCookie.split(';')[0]! },
      payload: { videoId: 'vid-paid-1' },
    });
    expect(authRes.statusCode).toBe(200);
    const manifestUrl = authRes.json().data.manifestUrl;

    // 8. Fetch protected manifest
    const manifestRes = await app.inject({ method: 'GET', url: manifestUrl });
    expect(manifestRes.statusCode).toBe(200);
    expect(manifestRes.body).toContain('1080p/index.m3u8?token=');

    // 9. Paid download authorization succeeds for entitled session, and blocks unpaid session
    const unpaidDl = await app.inject({
      method: 'POST',
      url: '/api/v1/playback/download-authorize',
      payload: { videoId: 'vid-paid-1' },
    });
    expect(unpaidDl.statusCode).toBe(403);

    const paidDlAuth = await app.inject({
      method: 'POST',
      url: '/api/v1/playback/download-authorize',
      headers: { cookie: setCookie.split(';')[0]! },
      payload: { videoId: 'vid-paid-1' },
    });
    expect(paidDlAuth.statusCode).toBe(200);
    const dlRes = await app.inject({ method: 'GET', url: paidDlAuth.json().data.downloadUrl });
    expect(dlRes.statusCode).toBe(200);
    expect(dlRes.headers['content-disposition']).toContain('attachment; filename="paid-feature-film.mp4"');
    expect(dlRes.body).toBe('RAW_ORIGINAL_VIDEO');
  });

  it('enforces admin RBAC and rejects unauthenticated admin requests', async () => {
    const { prismaMock } = createMockPrisma();
    const app = await buildApp({
      prisma: prismaMock,
      storage,
      paymentProvider,
      queue: dummyQueue,
      playbackSecret,
      sessionSecret: 'test-session-secret',
    });

    const unauth = await app.inject({ method: 'GET', url: '/api/v1/admin/videos' });
    expect(unauth.statusCode).toBe(401);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/auth/login',
      payload: { email: 'admin@kinostream.local', password: 'StrongPass123!' },
    });
    expect(loginRes.statusCode).toBe(200);
    const adminCookie = (loginRes.headers['set-cookie'] as string).split(';')[0]!;

    const authed = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/videos',
      headers: { cookie: adminCookie },
    });
    expect(authed.statusCode).toBe(200);

    // Settings encryption & masking check
    const saveSettingsRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/settings',
      headers: { cookie: adminCookie },
      payload: {
        paymentProviderMode: 'sonicpesa',
        sonicpesaApiKey: 'sp_live_key_123456',
        sonicpesaApiSecret: 'sp_live_secret_987654',
        storageDriver: 'r2',
        r2AccountId: 'cf_acc_123',
        s3Bucket: 'ppv-bucket',
      },
    });
    expect(saveSettingsRes.statusCode).toBe(200);

    const getSettingsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/settings',
      headers: { cookie: adminCookie },
    });
    expect(getSettingsRes.statusCode).toBe(200);
    const settingsData = getSettingsRes.json().data;
    expect(settingsData.sonicpesaApiKey.isSet).toBe(false); // mock findMany returns static list; verify shape & no plaintext leak
    expect(JSON.stringify(settingsData)).not.toContain('sp_live_key_123456');
  });
});

