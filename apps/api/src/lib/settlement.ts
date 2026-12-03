import type { PrismaClient } from '@ppv/database';
import { generateRandomToken, sha256Hex } from './security.js';

export interface SettlePurchaseInput {
  purchaseId: string;
  providerName: string;
  providerOrderId?: string;
  providerTransId?: string;
  amountTzs: number;
  currency: string;
  rawPayload?: unknown;
}

export interface SettlePurchaseResult {
  settled: boolean;
  alreadyPaid: boolean;
  entitlementId?: string;
  rawAccessToken?: string;
}

/**
 * Atomically settles a purchase to PAID and creates at most one ViewingEntitlement.
 * Rejects mismatched amount or currency to prevent tampering.
 */
export async function settlePurchaseAtomically(
  prisma: PrismaClient,
  input: SettlePurchaseInput
): Promise<SettlePurchaseResult> {
  return prisma.$transaction(async (tx) => {
    const purchase = await tx.purchase.findUnique({
      where: { id: input.purchaseId },
      include: { entitlement: true },
    });

    if (!purchase) {
      throw new Error(`Purchase not found: ${input.purchaseId}`);
    }

    if (purchase.status === 'PAID') {
      return {
        settled: true,
        alreadyPaid: true,
        entitlementId: purchase.entitlement?.id,
      };
    }

    if (purchase.status === 'REFUNDED') {
      throw new Error('Cannot settle a refunded purchase');
    }

    if (input.amountTzs < purchase.amountTzs) {
      throw new Error(
        `Amount mismatch: expected at least ${purchase.amountTzs} ${purchase.currency}, got ${input.amountTzs} ${input.currency}`
      );
    }

    if (input.currency.toUpperCase() !== purchase.currency.toUpperCase()) {
      throw new Error(`Currency mismatch: expected ${purchase.currency}, got ${input.currency}`);
    }

    await tx.purchase.update({
      where: { id: purchase.id },
      data: {
        status: 'PAID',
        paidAt: new Date(),
        providerOrderId: input.providerOrderId ?? purchase.providerOrderId,
      },
    });

    await tx.paymentTransaction.create({
      data: {
        purchaseId: purchase.id,
        provider: input.providerName,
        providerOrderId: input.providerOrderId ?? purchase.providerOrderId,
        providerTransId: input.providerTransId,
        amountTzs: input.amountTzs,
        currency: input.currency,
        status: 'PAID',
        rawResponse: (input.rawPayload ?? {}) as object,
      },
    });

    if (purchase.entitlement) {
      return {
        settled: true,
        alreadyPaid: false,
        entitlementId: purchase.entitlement.id,
      };
    }

    const rawAccessToken = generateRandomToken(32);
    const entitlement = await tx.viewingEntitlement.create({
      data: {
        purchaseId: purchase.id,
        videoId: purchase.videoId,
        anonymousSessionId: purchase.anonymousSessionId,
        accessTokenHash: sha256Hex(rawAccessToken),
        status: 'ACTIVE',
      },
    });

    return {
      settled: true,
      alreadyPaid: false,
      entitlementId: entitlement.id,
      rawAccessToken,
    };
  });
}

