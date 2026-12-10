import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { PrismaClient } from '@ppv/database';
import {
  MockPaymentAdapter,
  SonicPesaAdapter,
  createPaymentProviderFromEnv,
  type PaymentProvider,
} from '@ppv/payment-providers';
import {
  LocalStorageProvider,
  S3StorageProvider,
  createStorageProviderFromEnv,
  type StorageProvider,
} from '@ppv/storage';

export const SECRET_SETTING_KEYS = new Set([
  'sonicpesaApiKey',
  'sonicpesaApiSecret',
  'sonicpesaWebhookSecret',
  's3AccessKeyId',
  's3SecretAccessKey',
]);

export const PUBLIC_SETTING_KEYS = new Set(['brandName', 'brandTagline', 'supportEmail']);

function deriveAesKey(masterSecret: string): Buffer {
  return createHash('sha256').update(masterSecret).digest();
}

export function encryptSettingValue(plaintext: string, masterSecret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', deriveAesKey(masterSecret), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSettingValue(stored: string, masterSecret: string): string {
  if (!stored.startsWith('enc:v1:')) {
    return stored;
  }
  const parts = stored.split(':');
  if (parts.length !== 5) return '';
  const [, , ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || !dataHex) return '';
  const decipher = createDecipheriv('aes-256-gcm', deriveAesKey(masterSecret), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

export function maskSecretValue(plaintext: string | undefined): string {
  if (!plaintext) return '';
  if (plaintext.length <= 4) return '••••';
  return `••••••••${plaintext.slice(-4)}`;
}

export class RuntimeConfigService {
  private readonly prisma: PrismaClient;
  private readonly masterSecret: string;
  private readonly defaultStorage: StorageProvider;
  private readonly defaultPaymentProvider: PaymentProvider;
  private cache = new Map<string, string>();
  private cacheLoadedAt = 0;
  private readonly ttlMs = 15_000;

  constructor(
    prisma: PrismaClient,
    masterSecret: string,
    defaultStorage?: StorageProvider,
    defaultPaymentProvider?: PaymentProvider
  ) {
    this.prisma = prisma;
    this.masterSecret = masterSecret;
    this.defaultStorage = defaultStorage ?? createStorageProviderFromEnv(process.env);
    this.defaultPaymentProvider = defaultPaymentProvider ?? createPaymentProviderFromEnv(process.env);
  }

  invalidate(): void {
    this.cacheLoadedAt = 0;
    this.cache.clear();
  }

  async getAllDecrypted(): Promise<Map<string, string>> {
    if (Date.now() - this.cacheLoadedAt < this.ttlMs && this.cache.size > 0) {
      return this.cache;
    }
    try {
      const rows = await this.prisma.platformSetting.findMany();
      const next = new Map<string, string>();
      for (const row of rows) {
        next.set(
          row.key,
          SECRET_SETTING_KEYS.has(row.key) ? decryptSettingValue(row.value, this.masterSecret) : row.value
        );
      }
      this.cache = next;
      this.cacheLoadedAt = Date.now();
      return next;
    } catch {
      return new Map<string, string>();
    }
  }

  async getAdminMaskedView(): Promise<Record<string, unknown>> {
    const db = await this.getAllDecrypted();
    const val = (key: string, envFallback = '') => db.get(key) || envFallback;
    const secretView = (key: string, envFallback = '') => {
      const resolved = val(key, envFallback);
      return {
        isSet: Boolean(resolved),
        masked: maskSecretValue(resolved),
      };
    };

    return {
      brandName: val('brandName', process.env.NEXT_PUBLIC_BRAND_NAME || 'KinoStream'),
      brandTagline: val(
        'brandTagline',
        process.env.NEXT_PUBLIC_BRAND_TAGLINE || 'Independent Cinema & Documentaries on Demand'
      ),
      supportEmail: val('supportEmail', process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@kinostream.example'),

      paymentProviderMode: val('paymentProviderMode', process.env.PAYMENT_PROVIDER_MODE || 'mock'),
      sonicpesaBaseUrl: val('sonicpesaBaseUrl', process.env.SONICPESA_BASE_URL || 'https://api.sonicpesa.com/api/v1'),
      sonicpesaApiKey: secretView('sonicpesaApiKey', process.env.SONICPESA_API_KEY),
      sonicpesaApiSecret: secretView('sonicpesaApiSecret', process.env.SONICPESA_API_SECRET),
      sonicpesaWebhookSecret: secretView('sonicpesaWebhookSecret', process.env.SONICPESA_WEBHOOK_SECRET),

      storageDriver: val('storageDriver', process.env.STORAGE_DRIVER || 'local'),
      r2AccountId: val('r2AccountId', process.env.R2_ACCOUNT_ID || ''),
      s3Endpoint: val('s3Endpoint', process.env.S3_ENDPOINT || ''),
      s3Region: val('s3Region', process.env.S3_REGION || 'auto'),
      s3Bucket: val('s3Bucket', process.env.S3_BUCKET || ''),
      s3AccessKeyId: secretView('s3AccessKeyId', process.env.S3_ACCESS_KEY_ID),
      s3SecretAccessKey: secretView('s3SecretAccessKey', process.env.S3_SECRET_ACCESS_KEY),
      s3PublicCdnUrl: val('s3PublicCdnUrl', process.env.S3_PUBLIC_CDN_URL || ''),

      streamWatermarkText: val('streamWatermarkText', process.env.STREAM_WATERMARK_TEXT || ''),
      maxUploadSizeBytes: Number(val('maxUploadSizeBytes', process.env.MAX_UPLOAD_SIZE_BYTES || '5368709120')),
      withdrawalCommissionPercent: Number(val('withdrawalCommissionPercent', '10')),
      showCreatorCtaOnHome: val('showCreatorCtaOnHome', 'true') !== 'false',
    };
  }

  async saveSettings(updates: Record<string, string | number | undefined>): Promise<void> {
    for (const [key, raw] of Object.entries(updates)) {
      if (raw === undefined) continue;
      const strVal = String(raw).trim();
      // For secrets, ignore empty strings so existing saved secrets aren't wiped accidentally
      if (SECRET_SETTING_KEYS.has(key) && !strVal) continue;

      const valueToStore = SECRET_SETTING_KEYS.has(key)
        ? encryptSettingValue(strVal, this.masterSecret)
        : strVal;

      await this.prisma.platformSetting.upsert({
        where: { key },
        update: { value: valueToStore },
        create: { key, value: valueToStore },
      });
    }
    this.invalidate();
  }

  async getStorageProvider(): Promise<StorageProvider> {
    const db = await this.getAllDecrypted();
    const driver = (db.get('storageDriver') || '').toLowerCase();
    if (!driver) return this.defaultStorage;

    if (driver === 'r2' || driver === 's3') {
      const bucket = db.get('s3Bucket') || process.env.S3_BUCKET || '';
      const accessKeyId = db.get('s3AccessKeyId') || process.env.S3_ACCESS_KEY_ID || '';
      const secretAccessKey = db.get('s3SecretAccessKey') || process.env.S3_SECRET_ACCESS_KEY || '';
      const r2AccountId = db.get('r2AccountId') || process.env.R2_ACCOUNT_ID || '';
      const endpoint =
        db.get('s3Endpoint') ||
        process.env.S3_ENDPOINT ||
        (r2AccountId ? `https://${r2AccountId}.r2.cloudflarestorage.com` : undefined);

      if (!bucket || !accessKeyId || !secretAccessKey) {
        return this.defaultStorage;
      }

      const isR2 = driver === 'r2' || Boolean(endpoint?.includes('r2.cloudflarestorage.com'));
      return new S3StorageProvider({
        endpoint,
        region: db.get('s3Region') || process.env.S3_REGION || (isR2 ? 'auto' : 'us-east-1'),
        bucket,
        accessKeyId,
        secretAccessKey,
        publicCdnUrl: db.get('s3PublicCdnUrl') || process.env.S3_PUBLIC_CDN_URL,
        forcePathStyle: true,
        disableAcl: isR2,
      });
    }

    const apiUrl = (process.env.API_URL || '').replace(/\/+$/, '');
    const publicBase = apiUrl ? `${apiUrl}/api/v1/assets/public` : '/api/v1/assets/public';
    return new LocalStorageProvider(process.env.LOCAL_STORAGE_PATH || './storage', publicBase);
  }

  async getPaymentProvider(): Promise<PaymentProvider> {
    const db = await this.getAllDecrypted();
    const mode = (db.get('paymentProviderMode') || '').toLowerCase();
    if (!mode) return this.defaultPaymentProvider;

    if (mode === 'sonicpesa') {
      return new SonicPesaAdapter({
        baseUrl:
          db.get('sonicpesaBaseUrl') || process.env.SONICPESA_BASE_URL || 'https://api.sonicpesa.com/api/v1',
        apiKey: db.get('sonicpesaApiKey') || process.env.SONICPESA_API_KEY || '',
        apiSecret: db.get('sonicpesaApiSecret') || process.env.SONICPESA_API_SECRET || '',
        webhookSecret:
          db.get('sonicpesaWebhookSecret') ||
          db.get('sonicpesaApiSecret') ||
          process.env.SONICPESA_WEBHOOK_SECRET ||
          process.env.SONICPESA_API_SECRET ||
          '',
      });
    }

    return new MockPaymentAdapter(
      db.get('sonicpesaWebhookSecret') || process.env.SONICPESA_WEBHOOK_SECRET || 'mock-webhook-secret'
    );
  }
}

