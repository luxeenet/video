import { LocalStorageProvider } from './local.js';
import { S3StorageProvider } from './s3.js';
import type { StorageProvider } from './types.js';

export * from './types.js';
export * from './local.js';
export * from './s3.js';

export function createStorageProviderFromEnv(env: NodeJS.ProcessEnv = process.env): StorageProvider {
  const driver = (env.STORAGE_DRIVER || 'local').toLowerCase();
  const apiUrl = (env.API_URL || '').replace(/\/+$/, '');
  const publicBase = apiUrl ? `${apiUrl}/api/v1/assets/public` : '/api/v1/assets/public';

  if (driver === 's3' || driver === 'r2') {
    const bucket = env.S3_BUCKET;
    const accessKeyId = env.S3_ACCESS_KEY_ID;
    const secretAccessKey = env.S3_SECRET_ACCESS_KEY;
    const r2AccountId = env.R2_ACCOUNT_ID;
    const endpoint =
      env.S3_ENDPOINT || (r2AccountId ? `https://${r2AccountId}.r2.cloudflarestorage.com` : undefined);
    const isR2 = driver === 'r2' || Boolean(endpoint?.includes('r2.cloudflarestorage.com'));

    if (!bucket || !accessKeyId || !secretAccessKey) {
      throw new Error('R2/S3 storage driver selected, but S3_BUCKET / S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY are missing.');
    }
    return new S3StorageProvider({
      endpoint,
      region: env.S3_REGION || (isR2 ? 'auto' : 'us-east-1'),
      bucket,
      accessKeyId,
      secretAccessKey,
      publicCdnUrl: env.S3_PUBLIC_CDN_URL,
      forcePathStyle: env.S3_FORCE_PATH_STYLE !== 'false',
      disableAcl: isR2,
    });
  }

  return new LocalStorageProvider(env.LOCAL_STORAGE_PATH || './storage', publicBase);
}

