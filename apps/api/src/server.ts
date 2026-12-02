import 'dotenv/config';
import { prisma } from '@ppv/database';
import { createPaymentProviderFromEnv } from '@ppv/payment-providers';
import { createStorageProviderFromEnv } from '@ppv/storage';
import { buildApp } from './app.js';
import { createBullMqQueue } from './lib/queue.js';

async function start() {
  const port = Number(process.env.PORT || 4000);
  const host = process.env.HOST || '0.0.0.0';

  const storage = createStorageProviderFromEnv(process.env);
  const paymentProvider = createPaymentProviderFromEnv(process.env);
  const queue = createBullMqQueue(process.env.REDIS_URL || 'redis://127.0.0.1:6379');

  const app = await buildApp({
    prisma,
    storage,
    paymentProvider,
    queue,
    playbackSecret: process.env.PLAYBACK_TOKEN_SECRET || 'dev-playback-secret-change-in-production',
    sessionSecret: process.env.SESSION_SECRET || 'dev-session-secret-change-in-production',
    corsOrigin: process.env.APP_URL || 'http://localhost:3000',
  });

  const shutdown = async () => {
    await app.close();
    await queue.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port, host });
  console.log(`[api] Listening on http://${host}:${port}`);
}

start().catch((err) => {
  console.error('[api] Failed to start:', err);
  process.exit(1);
});

