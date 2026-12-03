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
        <div className="rounded-2xl border border-white/10 bg-[#12151b] p-6 shadow-xl">
          {error ? (
            <div className="text-center space-y-3">
              <XCircle className="mx-auto h-10 w-10 text-red-400" />
              <h1 className="text-lg font-semibold text-white">Checkout Unavailable</h1>
              <p className="text-sm text-zinc-400">{error}</p>
            </div>
          ) : !purchase ? (
            <div className="flex flex-col items-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
              <p className="mt-3 text-sm text-zinc-400">Loading payment details...</p>
            </div>
          ) : purchase.status === 'PAID' ? (
            <div className="text-center space-y-4">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
              <h1 className="text-xl font-bold text-white">Payment Confirmed</h1>
              <p className="text-sm text-zinc-400">
                Your lifetime access to <span className="font-medium text-white">{purchase.videoTitle}</span> is ready.
              </p>
              <div className="rounded-xl border border-white/10 bg-[#181c24] p-3 text-xs text-zinc-400">
                Save your Purchase Reference for recovery: <strong className="text-white">{purchase.reference}</strong>
              </div>
              <button
                type="button"
                onClick={() => router.push(`/watch/${purchase.videoSlug}`)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500"
              >
                Watch Video Now <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : purchase.status === 'FAILED' || purchase.status === 'CANCELLED' ? (
            <div className="text-center space-y-4">
              <XCircle className="mx-auto h-12 w-12 text-red-400" />
              <h1 className="text-xl font-bold text-white">Payment {purchase.status.toLowerCase()}</h1>
              <p className="text-sm text-zinc-400">No funds were charged. You can try again from the video page.</p>
              <Link
                href={`/watch/${purchase.videoSlug}`}
                className="inline-flex w-full items-center justify-center rounded-full bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500"
              >
                Return to Video
              </Link>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <Clock className="h-8 w-8 text-blue-400 shrink-0" />
                <div>
                  <h1 className="text-lg font-bold text-white">Waiting for Mobile Money PIN</h1>
                  <p className="text-xs text-zinc-400">Reference: {purchase.reference}</p>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#181c24] p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Video</span>
                  <span className="font-medium text-white">{purchase.videoTitle}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Amount</span>
                  <span className="font-bold text-white">{formatTzs(purchase.amountTzs)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Phone</span>
                  <span className="font-medium text-white">{purchase.buyerPhoneMasked}</span>
                </div>
              </div>

              <div className="rounded-xl border border-blue-500/25 bg-blue-500/10 p-3 text-xs text-blue-200">
                Check your phone ({purchase.buyerPhoneMasked}) for the Mobile Money USSD prompt and enter your PIN to
                complete payment. This page updates automatically.
              </div>

              {process.env.NODE_ENV !== 'production' && (
                <div className="border-t border-white/10 pt-4 space-y-2">
                  <p className="text-[11px] font-medium text-zinc-500 uppercase">Dev/Test Simulation Controls</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => handleMockSimulate('SUCCESS')}
                      className="flex-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 py-1.5 text-xs font-medium text-emerald-300"
                    >
                      Simulate Paid
                    </button>
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => handleMockSimulate('REJECTED')}
                      className="flex-1 rounded-full border border-red-500/30 bg-red-500/10 py-1.5 text-xs font-medium text-red-300"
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
