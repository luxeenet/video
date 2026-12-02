'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { CheckCircle2, Clock, XCircle, Loader2, ArrowRight } from 'lucide-react';
import { formatTzs } from '@ppv/shared';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch } from '@/lib/api';

interface PurchaseInfo {
  reference: string;
  videoTitle: string;
  videoSlug: string;
  amountTzs: number;
  status: string;
  buyerPhoneMasked: string | null;
  hasActiveEntitlement: boolean;
}

export default function CheckoutPage() {
  const { reference } = useParams<{ reference: string }>();
  const router = useRouter();
  const [purchase, setPurchase] = useState<PurchaseInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);

  const loadPurchase = async () => {
    try {
      const res = await apiFetch<{ data: PurchaseInfo }>(`/api/v1/purchases/${encodeURIComponent(reference)}`);
      setPurchase(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purchase not found');
    }
  };

  useEffect(() => {
    loadPurchase();
  }, [reference]);

  useEffect(() => {
    if (!purchase || purchase.status === 'PAID' || purchase.status === 'FAILED' || purchase.status === 'CANCELLED') {
      return;
    }

    const interval = setInterval(async () => {
      try {
        const res = await apiFetch<{ data: { status: string; videoSlug: string; hasActiveEntitlement: boolean } }>(
          `/api/v1/payments/${encodeURIComponent(reference)}/status`
        );
        if (res.data.status === 'PAID' && res.data.hasActiveEntitlement) {
          setPurchase((prev) => (prev ? { ...prev, status: 'PAID', hasActiveEntitlement: true } : prev));
          clearInterval(interval);
        } else if (res.data.status !== purchase.status) {
          setPurchase((prev) => (prev ? { ...prev, status: res.data.status } : prev));
        }
      } catch {
        // continue polling
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [purchase?.status, reference]);

  const handleMockSimulate = async (status: 'SUCCESS' | 'REJECTED') => {
    setSimulating(true);
    try {
      await apiFetch('/api/v1/payments/mock/simulate', {
        method: 'POST',
        body: JSON.stringify({ reference, status }),
      });
      await loadPurchase();
    } catch {
      // mock endpoint disabled in live mode
    } finally {
      setSimulating(false);
    }
  };

  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          {error ? (
            <div className="text-center space-y-3">
              <XCircle className="mx-auto h-10 w-10 text-red-500" />
              <h1 className="text-lg font-semibold text-gray-900">Checkout Unavailable</h1>
              <p className="text-sm text-gray-600">{error}</p>
            </div>
          ) : !purchase ? (
            <div className="flex flex-col items-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
              <p className="mt-3 text-sm text-gray-500">Loading payment details...</p>
            </div>
          ) : purchase.status === 'PAID' ? (
            <div className="text-center space-y-4">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
              <h1 className="text-xl font-bold text-gray-900">Payment Confirmed</h1>
              <p className="text-sm text-gray-600">
                Your lifetime access to <span className="font-medium text-gray-900">{purchase.videoTitle}</span> is
                ready.
              </p>
              <div className="rounded-md border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
                Save your Purchase Reference for recovery: <strong className="text-gray-900">{purchase.reference}</strong>
              </div>
              <button
                type="button"
                onClick={() => router.push(`/watch/${purchase.videoSlug}`)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
              >
                Watch Video Now <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : purchase.status === 'FAILED' || purchase.status === 'CANCELLED' ? (
            <div className="text-center space-y-4">
              <XCircle className="mx-auto h-12 w-12 text-red-500" />
              <h1 className="text-xl font-bold text-gray-900">Payment {purchase.status.toLowerCase()}</h1>
              <p className="text-sm text-gray-600">No funds were charged. You can try again from the video page.</p>
              <Link
                href={`/watch/${purchase.videoSlug}`}
                className="inline-flex w-full items-center justify-center rounded-md bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
              >
                Return to Video
              </Link>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <Clock className="h-8 w-8 text-blue-600 shrink-0" />
                <div>
                  <h1 className="text-lg font-bold text-gray-900">Waiting for Mobile Money PIN</h1>
                  <p className="text-xs text-gray-500">Reference: {purchase.reference}</p>
                </div>
              </div>

              <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Video</span>
                  <span className="font-medium text-gray-900">{purchase.videoTitle}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Amount</span>
                  <span className="font-bold text-gray-900">{formatTzs(purchase.amountTzs)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Phone</span>
                  <span className="font-medium text-gray-900">{purchase.buyerPhoneMasked}</span>
                </div>
              </div>

              <div className="rounded-md border border-blue-100 bg-blue-50 p-3 text-xs text-blue-800">
                Check your phone ({purchase.buyerPhoneMasked}) for the SonicPesa USSD prompt and enter your PIN to
                complete payment. This page updates automatically.
              </div>

              {process.env.NODE_ENV !== 'production' && (
                <div className="border-t border-gray-200 pt-4 space-y-2">
                  <p className="text-[11px] font-medium text-gray-400 uppercase">Dev/Test Simulation Controls</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => handleMockSimulate('SUCCESS')}
                      className="flex-1 rounded border border-emerald-300 bg-emerald-50 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                    >
                      Simulate Paid
                    </button>
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => handleMockSimulate('REJECTED')}
                      className="flex-1 rounded border border-red-300 bg-red-50 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                    >
                      Simulate Failed
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

