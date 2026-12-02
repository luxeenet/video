import type { PurchaseStatus } from '@ppv/shared';

export interface CreatePaymentOrderInput {
  purchaseReference: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string; // Format: 255XXXXXXXXX
  amountTzs: number; // Integer TZS
  currency: 'TZS';
}

export interface CreatePaymentOrderResult {
  providerName: string;
  providerOrderId: string;
  status: PurchaseStatus;
  message: string;
  rawRequest: Record<string, unknown>;
  rawResponse: Record<string, unknown>;
}

export interface OrderStatusResult {
  providerOrderId: string;
  status: PurchaseStatus;
  amountTzs?: number;
  currency?: string;
  providerTransId?: string;
  rawResponse: Record<string, unknown>;
}

export interface ParsedWebhookEvent {
  event: string;
  providerOrderId: string;
  providerTransId?: string;
  amountTzs: number;
  currency: string;
  status: PurchaseStatus;
  timestamp?: string;
}

export interface PaymentProvider {
  readonly name: string;
  createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult>;
  checkOrderStatus(providerOrderId: string): Promise<OrderStatusResult>;
  verifyWebhookSignature(rawBody: string | Buffer, signature: string | undefined): boolean;
  parseWebhookPayload(payload: unknown): ParsedWebhookEvent;
}

