import { createHmac, timingSafeEqual } from 'node:crypto';
import type { PurchaseStatus } from '@ppv/shared';
import type {
  CreatePaymentOrderInput,
  CreatePaymentOrderResult,
  OrderStatusResult,
  ParsedWebhookEvent,
  PaymentProvider,
} from './types.js';

export interface SonicPesaConfig {
  baseUrl: string;
  apiKey: string;
  apiSecret: string;
  webhookSecret?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export function mapSonicPesaStatus(rawStatus: string | undefined): PurchaseStatus {
  switch ((rawStatus || '').toUpperCase()) {
    case 'SUCCESS':
    case 'COMPLETED':
    case 'PAID':
      return 'PAID';
    case 'PENDING':
    case 'PROCESSING':
      return 'PENDING';
    case 'CANCELLED':
    case 'CANCELED':
      return 'CANCELLED';
    case 'REJECTED':
    case 'FAILED':
      return 'FAILED';
    case 'EXPIRED':
      return 'EXPIRED';
    default:
      return 'PENDING';
  }
}

export class SonicPesaAdapter implements PaymentProvider {
  readonly name = 'sonicpesa';
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly webhookSecret: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;

  constructor(config: SonicPesaConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.apiKey = config.apiKey;
    this.apiSecret = config.apiSecret;
    this.webhookSecret = config.webhookSecret || config.apiSecret;
    this.fetchFn = config.fetchImpl ?? fetch;
    this.timeoutMs = config.timeoutMs ?? 15_000;
  }

  async createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult> {
    if (!this.apiKey) {
      throw new Error('SONICPESA_API_KEY is not configured');
    }
    if (!Number.isInteger(input.amountTzs) || input.amountTzs <= 0) {
      throw new Error('Amount must be a positive integer in TZS');
    }

    const requestBody = {
      buyer_name: input.buyerName,
      buyer_email: input.buyerEmail,
      buyer_phone: input.buyerPhone,
      amount: input.amountTzs,
      currency: input.currency,
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchFn(`${this.baseUrl}/payment/create_order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-KEY': this.apiKey,
          'X-API-SECRET': this.apiSecret,
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      const json = (await response.json()) as Record<string, unknown>;
      if (!response.ok || json.status !== 'success') {
        const msg = typeof json.message === 'string' ? json.message : `SonicPesa HTTP ${response.status}`;
        throw new Error(`SonicPesa create_order failed: ${msg}`);
      }

      const data = (json.data ?? {}) as Record<string, unknown>;
      const orderId = String(data.order_id || '');
      if (!orderId) {
        throw new Error('SonicPesa create_order response missing data.order_id');
      }

      return {
        providerName: this.name,
        providerOrderId: orderId,
        status: mapSonicPesaStatus(typeof data.status === 'string' ? data.status : 'PENDING'),
        message: typeof json.message === 'string' ? json.message : 'Push USSD sent to customer phone',
        rawRequest: requestBody,
        rawResponse: json,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async checkOrderStatus(providerOrderId: string): Promise<OrderStatusResult> {
    if (!this.apiKey) {
      throw new Error('SONICPESA_API_KEY is not configured');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchFn(`${this.baseUrl}/payment/order_status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-KEY': this.apiKey,
          'X-API-SECRET': this.apiSecret,
        },
        body: JSON.stringify({ order_id: providerOrderId }),
        signal: controller.signal,
      });

      const json = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        const msg = typeof json.message === 'string' ? json.message : `SonicPesa HTTP ${response.status}`;
        throw new Error(`SonicPesa order_status failed: ${msg}`);
      }

      const data = (json.data ?? json) as Record<string, unknown>;
      const rawStatus =
        typeof data.payment_status === 'string'
          ? data.payment_status
          : typeof data.status === 'string'
            ? data.status
            : undefined;
      const amount = typeof data.amount === 'number' ? Math.trunc(data.amount) : undefined;

      return {
        providerOrderId,
        status: mapSonicPesaStatus(rawStatus),
        amountTzs: amount,
        currency: typeof data.currency === 'string' ? data.currency : undefined,
        providerTransId: typeof data.transid === 'string' ? data.transid : undefined,
        rawResponse: json,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  verifyWebhookSignature(rawBody: string | Buffer, signature: string | undefined): boolean {
    if (!signature || !this.webhookSecret) {
      return false;
    }
    const expected = createHmac('sha256', this.webhookSecret).update(rawBody).digest('hex');
    const actual = signature.trim().toLowerCase();
    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(actual, 'utf8');
    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }
    return timingSafeEqual(expectedBuf, actualBuf);
  }

  parseWebhookPayload(payload: unknown): ParsedWebhookEvent {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Invalid SonicPesa webhook payload');
    }
    const obj = payload as Record<string, unknown>;
    const providerOrderId = String(obj.order_id || '');
    const amountRaw = Number(obj.amount);
    const currency = String(obj.currency || '');
    const status = mapSonicPesaStatus(typeof obj.status === 'string' ? obj.status : undefined);
    const event = String(obj.event || 'payment.update');

    if (!providerOrderId) {
      throw new Error('SonicPesa webhook payload missing order_id');
    }
    if (!Number.isInteger(amountRaw) || amountRaw < 0) {
      throw new Error('SonicPesa webhook payload invalid amount');
    }

    return {
      event,
      providerOrderId,
      providerTransId: typeof obj.transid === 'string' ? obj.transid : undefined,
      amountTzs: amountRaw,
      currency: currency || 'TZS',
      status,
      timestamp: typeof obj.timestamp === 'string' ? obj.timestamp : undefined,
    };
  }
}

