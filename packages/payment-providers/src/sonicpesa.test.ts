import { createHmac } from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import { SonicPesaAdapter, mapSonicPesaStatus } from './sonicpesa.js';

describe('@ppv/payment-providers SonicPesaAdapter', () => {
  it('maps SonicPesa statuses accurately', () => {
    expect(mapSonicPesaStatus('SUCCESS')).toBe('PAID');
    expect(mapSonicPesaStatus('PENDING')).toBe('PENDING');
    expect(mapSonicPesaStatus('CANCELLED')).toBe('CANCELLED');
    expect(mapSonicPesaStatus('REJECTED')).toBe('FAILED');
  });

  it('creates an order via SonicPesa API contract', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: 'success',
        message: 'Payment order created successfully!',
        data: {
          order_id: 'sp_69be15e08c830',
          amount: 5000,
          currency: 'TZS',
          status: 'PENDING',
          msisdn: '255788123456',
        },
      }),
    });

    const adapter = new SonicPesaAdapter({
      baseUrl: 'https://api.sonicpesa.com/api/v1',
      apiKey: 'test-key',
      apiSecret: 'test-secret',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const res = await adapter.createOrder({
      purchaseReference: 'PPV-2026-001',
      buyerName: 'Juma Ally',
      buyerEmail: 'juma@example.com',
      buyerPhone: '255788123456',
      amountTzs: 5000,
      currency: 'TZS',
    });

    expect(res.providerOrderId).toBe('sp_69be15e08c830');
    expect(res.status).toBe('PENDING');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const callInit = fetchMock.mock.calls[0]?.[1] as { headers?: Record<string, string> };
    expect(callInit.headers?.['X-API-KEY']).toBe('test-key');
    expect(callInit.headers?.['X-API-SECRET']).toBe('test-secret');
  });

  it('checks order_status using payment_status field from SonicPesa docs', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: 'success',
        data: {
          order_id: 'sp_67890abcdef',
          payment_status: 'SUCCESS',
          amount: 10000,
          currency: 'TZS',
          phone: '255657779003',
          transid: 'TXN987654',
        },
      }),
    });

    const adapter = new SonicPesaAdapter({
      baseUrl: 'https://api.sonicpesa.com/api/v1',
      apiKey: 'test-key',
      apiSecret: 'test-secret',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const statusRes = await adapter.checkOrderStatus('sp_67890abcdef');
    expect(statusRes.status).toBe('PAID');
    expect(statusRes.providerTransId).toBe('TXN987654');
    expect(statusRes.amountTzs).toBe(10000);
  });

  it('verifies valid and invalid HMAC-SHA256 webhook signatures', () => {
    const secret = 'super-secret-key';
    const adapter = new SonicPesaAdapter({
      baseUrl: 'https://api.sonicpesa.com/api/v1',
      apiKey: 'k',
      apiSecret: secret,
    });

    const rawBody = JSON.stringify({
      event: 'payment.success',
      order_id: 'sp_123',
      amount: 5000,
      currency: 'TZS',
      status: 'SUCCESS',
      transid: 'TXN123',
    });

    const validSig = createHmac('sha256', secret).update(rawBody).digest('hex');
    expect(adapter.verifyWebhookSignature(rawBody, validSig)).toBe(true);
    expect(adapter.verifyWebhookSignature(rawBody, 'deadbeef')).toBe(false);
    expect(adapter.verifyWebhookSignature(rawBody, undefined)).toBe(false);
  });
});

