import { z } from 'zod';

export const TZ_PHONE_REGEX = /^255[67]\d{8}$/;

export function normalizeTzPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  if (digits.startsWith('255') && digits.length === 12 && TZ_PHONE_REGEX.test(digits)) {
    return digits;
  }
  if (digits.startsWith('0') && digits.length === 10) {
    const converted = `255${digits.slice(1)}`;
    return TZ_PHONE_REGEX.test(converted) ? converted : null;
  }
  if ((digits.startsWith('6') || digits.startsWith('7')) && digits.length === 9) {
    const converted = `255${digits}`;
    return TZ_PHONE_REGEX.test(converted) ? converted : null;
  }
  return null;
}

export function formatTzs(amount: number): string {
  if (!Number.isInteger(amount) || amount < 0) {
    return 'TZS 0';
  }
  return `TZS ${amount.toLocaleString('en-US')}`;
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${minutes}:${pad(seconds)}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'video';
}

export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone || phone.length < 7) return null;
  return `${phone.slice(0, 5)}****${phone.slice(-3)}`;
}

// --- Zod Schemas ---

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const createPurchaseSchema = z.object({
  videoId: z.string().min(1),
  buyerName: z.string().trim().min(2).max(100).optional(),
  buyerEmail: z.string().trim().email().optional(),
  buyerPhone: z.string().trim().min(9).max(20),
});

export const initiateSonicPesaSchema = z.object({
  purchaseReference: z.string().min(4).max(64),
  buyerPhone: z.string().trim().min(9).max(20).optional(),
  buyerName: z.string().trim().min(2).max(100).optional(),
  buyerEmail: z.string().trim().email().optional(),
});

export const playbackAuthorizeSchema = z.object({
  videoId: z.string().min(1),
  accessToken: z.string().min(16).optional(),
});

export const recoverAccessSchema = z.object({
  reference: z.string().trim().min(4).max(64),
  buyerPhone: z.string().trim().min(9).max(20),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
});

export const createVideoSchema = z.object({
  title: z.string().trim().min(2).max(200),
  slug: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().min(1).max(5000),
  categoryId: z.string().min(1).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  accessType: z.enum(['FREE', 'PAID']).default('PAID'),
  priceTzs: z.number().int().min(0).max(100_000_000).default(0),
  isFeatured: z.boolean().default(false),
  relatedVideoIds: z.array(z.string().min(1)).max(12).optional(),
});

export const updateVideoSchema = createVideoSchema.partial().extend({
  status: z.enum(['DRAFT', 'PROCESSING', 'READY', 'PUBLISHED', 'UNPUBLISHED', 'FAILED']).optional(),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(500).optional(),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});

export const updateCategorySchema = createCategorySchema.partial();

export const updateSettingsSchema = z.object({
  brandName: z.string().trim().min(1).max(80).optional(),
  brandTagline: z.string().trim().max(200).optional(),
  supportEmail: z.string().trim().email().optional(),

  // Payment Gateway (SonicPesa)
  paymentProviderMode: z.enum(['mock', 'sonicpesa']).optional(),
  sonicpesaBaseUrl: z.string().trim().url().optional(),
  sonicpesaApiKey: z.string().trim().max(256).optional(),
  sonicpesaApiSecret: z.string().trim().max(256).optional(),
  sonicpesaWebhookSecret: z.string().trim().max(256).optional(),

  // Storage (Local / Cloudflare R2 / S3)
  storageDriver: z.enum(['local', 'r2', 's3']).optional(),
  r2AccountId: z.string().trim().max(128).optional(),
  s3Endpoint: z.string().trim().max(256).optional(),
  s3Region: z.string().trim().max(64).optional(),
  s3Bucket: z.string().trim().max(128).optional(),
  s3AccessKeyId: z.string().trim().max(256).optional(),
  s3SecretAccessKey: z.string().trim().max(256).optional(),
  s3PublicCdnUrl: z.string().trim().max(256).optional(),

  // Video Processing
  streamWatermarkText: z.string().trim().max(80).optional(),
  maxUploadSizeBytes: z.coerce.number().int().min(1048576).max(21474836480).optional(),

  // Marketplace Commission (%) & Home Banner
  withdrawalCommissionPercent: z.coerce.number().int().min(0).max(50).optional(),
  showCreatorCtaOnHome: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
});

export const creatorRegisterSchema = z.object({
  email: z.string().trim().email(),
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(20).optional(),
  password: z.string().min(8).max(128),
});

export const creatorLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
});

export const PLATFORM_TEMPLATES = [
  'cinema-dark',
  'minimal-grid',
  'spotlight-pro',
  'vertical-feed',
  'creator-vault',
  'retro-tv',
] as const;

export type PlatformTemplateId = (typeof PLATFORM_TEMPLATES)[number];

export const createPlatformSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(400).optional(),
  templateId: z.enum(PLATFORM_TEMPLATES).default('cinema-dark'),
});

export const updatePlatformSchema = createPlatformSchema.partial();

export const createWithdrawalSchema = z.object({
  grossAmountTzs: z.number().int().min(1000).max(100_000_000),
  method: z.enum(['M-Pesa', 'Tigo Pesa', 'Airtel Money', 'Halopesa', 'CRDB Bank', 'NMB Bank']),
  accountNumber: z.string().trim().min(5).max(40),
  accountName: z.string().trim().min(2).max(100),
});

export const createAdminUserSchema = z.object({
  email: z.string().trim().email(),
  name: z.string().trim().min(2).max(100),
  password: z.string().min(10).max(128),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'EDITOR']).default('EDITOR'),
});

