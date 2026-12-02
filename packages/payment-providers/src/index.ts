import { MockPaymentAdapter } from './mock.js';
import { SonicPesaAdapter } from './sonicpesa.js';
import type { PaymentProvider } from './types.js';

export * from './types.js';
export * from './sonicpesa.js';
export * from './mock.js';

export function createPaymentProviderFromEnv(env: NodeJS.ProcessEnv = process.env): PaymentProvider {
  const mode = (env.PAYMENT_PROVIDER_MODE || 'mock').toLowerCase();
  if (mode === 'sonicpesa') {
    return new SonicPesaAdapter({
      baseUrl: env.SONICPESA_BASE_URL || 'https://api.sonicpesa.com/api/v1',
      apiKey: env.SONICPESA_API_KEY || '',
      apiSecret: env.SONICPESA_API_SECRET || '',
      webhookSecret: env.SONICPESA_WEBHOOK_SECRET || env.SONICPESA_API_SECRET || '',
    });
  }
  return new MockPaymentAdapter(env.SONICPESA_WEBHOOK_SECRET || 'mock-webhook-secret');
}

