import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { mapSonicPesaStatus } from './sonicpesa.js';
import type {
  CreatePaymentOrderInput,
  CreatePaymentOrderResult,
  OrderStatusResult,
  ParsedWebhookEvent,
  PaymentProvider,
} from './types.js';

export class MockPaymentAdapter implements PaymentProvider {
  readonly name = 'sonicpesa-mock';
  private readonly webhookSecret: string;
  private readonly orders = new Map<string, OrderStatusResult>();

  constructor(webhookSecret = 'mock-webhook-secret') {
    this.webhookSecret = webhookSecret;
  }

  async createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult> {
    const orderId = `sp_mock_${randomUUID().slice(0, 12)}`;
    const initial: OrderStatusResult = {
      providerOrderId: orderId,
      status: 'PENDING',
      amountTzs: input.amountTzs,
      currency: input.currency,
      rawResponse: {
        status: 'success',
        data: {
          order_id: orderId,
          amount: input.amountTzs,
          currency: input.currency,
          status: 'PENDING',
          msisdn: input.buyerPhone,
        },
      },
    };
    this.orders.set(orderId, initial);
    return {
      providerName: this.name,
      providerOrderId: orderId,
      status: 'PENDING',
      message: 'Mock USSD push initiated (dev/test mode)',
      rawRequest: {
        buyer_name: input.buyerName,
        buyer_email: input.buyerEmail,
        buyer_phone: input.buyerPhone,
        amount: input.amountTzs,
        currency: input.currency,
      },
      rawResponse: initial.rawResponse,
    };
  }

  async checkOrderStatus(providerOrderId: string): Promise<OrderStatusResult> {
    const existing = this.orders.get(providerOrderId);
    if (!existing) {
      return {
        providerOrderId,
        status: 'PENDING',
        rawResponse: { order_id: providerOrderId, status: 'PENDING' },
      };
    }
    return existing;
  }

  setMockOrderStatus(providerOrderId: string, rawStatus: string, transId?: string): void {
    const existing = this.orders.get(providerOrderId);
    this.orders.set(providerOrderId, {
      providerOrderId,
      status: mapSonicPesaStatus(rawStatus),
      amountTzs: existing?.amountTzs,
      currency: existing?.currency ?? 'TZS',
      providerTransId: transId ?? `MOCKTXN_${randomUUID().slice(0, 8)}`,
      rawResponse: { order_id: providerOrderId, status: rawStatus, transid: transId },
    });
  }

  signWebhook(rawBody: string | Buffer): string {
    return createHmac('sha256', this.webhookSecret).update(rawBody).digest('hex');
  }

  verifyWebhookSignature(rawBody: string | Buffer, signature: string | undefined): boolean {
    if (!signature) return false;
    const expected = this.signWebhook(rawBody);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature.trim().toLowerCase(), 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  parseWebhookPayload(payload: unknown): ParsedWebhookEvent {
    const obj = (payload ?? {}) as Record<string, unknown>;
    return {
      event: String(obj.event || 'payment.success'),
      providerOrderId: String(obj.order_id || ''),
      providerTransId: typeof obj.transid === 'string' ? obj.transid : undefined,
      amountTzs: Number(obj.amount || 0),
      currency: String(obj.currency || 'TZS'),
      status: mapSonicPesaStatus(typeof obj.status === 'string' ? obj.status : 'PENDING'),
      timestamp: typeof obj.timestamp === 'string' ? obj.timestamp : new Date().toISOString(),
    };
  }
}

