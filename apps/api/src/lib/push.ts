import * as webPush from 'web-push';
import type { PrismaClient } from '@ppv/database';

export interface PushVideoPayload {
  id: string;
  title: string;
  slug: string;
  platformId?: string | null;
  platformName?: string | null;
  staticThumbnailUrl?: string | null;
}

export async function getOrCreateVapidKeys(
  prisma: PrismaClient
): Promise<{ publicKey: string; privateKey: string; subject: string }> {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const envEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@zambizaleo.online';
  const subject = envEmail.startsWith('mailto:') ? envEmail : `mailto:${envEmail}`;

  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate, subject };
  }

  const rows = await prisma.platformSetting.findMany({
    where: { key: { in: ['vapidPublicKey', 'vapidPrivateKey'] } },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const existingPublic = map.get('vapidPublicKey');
  const existingPrivate = map.get('vapidPrivateKey');

  if (existingPublic && existingPrivate) {
    return { publicKey: existingPublic, privateKey: existingPrivate, subject };
  }

  const generated = webPush.generateVAPIDKeys();
  await prisma.$transaction([
    prisma.platformSetting.upsert({
      where: { key: 'vapidPublicKey' },
      create: { key: 'vapidPublicKey', value: generated.publicKey },
      update: { value: generated.publicKey },
    }),
    prisma.platformSetting.upsert({
      where: { key: 'vapidPrivateKey' },
      create: { key: 'vapidPrivateKey', value: generated.privateKey },
      update: { value: generated.privateKey },
    }),
  ]);

  return { publicKey: generated.publicKey, privateKey: generated.privateKey, subject };
}

/**
 * Dispatches web push notifications to subscribed browsers/installed PWAs
 * when a new video is published. Automatically prunes expired subscriptions.
 */
export async function sendNewVideoPushNotifications(
  prisma: PrismaClient,
  video: PushVideoPayload
): Promise<void> {
  try {
    const { publicKey, privateKey, subject } = await getOrCreateVapidKeys(prisma);
    webPush.setVapidDetails(subject, publicKey, privateKey);

    const scopePlatformId = video.platformId ?? null;
    const subscriptions = await prisma.pushSubscription.findMany({
      where: scopePlatformId ? { platformId: scopePlatformId } : { platformId: null },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });

    if (subscriptions.length === 0) return;

    const senderName = video.platformName || process.env.NEXT_PUBLIC_BRAND_NAME || 'Zambizaleo';
    const payload = JSON.stringify({
      title: `Video Mpya • ${senderName}`,
      body: video.title,
      url: `/${video.slug}`,
      icon: video.staticThumbnailUrl || '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
    });

    const expiredIds: string[] = [];
    await Promise.all(
      subscriptions.map(async (sub) => {
        try {
          await webPush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload
          );
        } catch (err) {
          const statusCode = (err as { statusCode?: number }).statusCode;
          if (statusCode === 404 || statusCode === 410) {
            expiredIds.push(sub.id);
          }
        }
      })
    );

    if (expiredIds.length > 0) {
      await prisma.pushSubscription.deleteMany({
        where: { id: { in: expiredIds } },
      });
    }
  } catch {
    // Non-blocking: push delivery errors should never break publishing
  }
}
