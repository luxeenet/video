'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { CheckCircle2, Clock, XCircle, Loader2, ArrowRight, ArrowLeft } from 'lucide-react';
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
  platform?: {
    id: string;
    name: string;
    slug: string;
    templateId: string;
  } | null;
}

function getCheckoutCtaClass(templateId?: string | null): string {
  switch (templateId) {
    case 'cinema-dark':
      return 'bg-amber-500 text-black hover:bg-amber-400 font-semibold';
    case 'minimal-grid':
      return 'bg-stone-900 text-white hover:bg-stone-800';
    case 'spotlight-pro':
      return 'bg-cyan-400 text-slate-950 hover:bg-cyan-300 font-semibold';
    case 'vertical-feed':
      return 'bg-purple-600 text-white hover:bg-purple-500';
    case 'creator-vault':
      return 'bg-emerald-400 text-slate-950 hover:bg-emerald-300 font-semibold';
    case 'retro-tv':
      return 'bg-rose-500 text-white hover:bg-rose-400';
    default:
      return 'bg-blue-600 text-white hover:bg-blue-500';
  }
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

  const platform = purchase?.platform ?? null;
  const isLight = platform?.templateId === 'minimal-grid';
  const ctaClass = getCheckoutCtaClass(platform?.templateId);

  const pageShell = (
    <main className="mx-auto w-full max-w-lg flex-1 px-4 py-12 sm:px-6">
      <div
        className={`rounded-2xl border p-6 shadow-xl ${
          isLight ? 'border-stone-200 bg-white text-stone-900' : 'border-white/10 bg-[#12151b] text-white'
        }`}
      >
        {error ? (
          <div className="text-center space-y-3">
            <XCircle className="mx-auto h-10 w-10 text-red-400" />
            <h1 className="text-lg font-semibold">Malipo Hayapatikani</h1>
            <p className={`text-sm ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>{error}</p>
          </div>
        ) : !purchase ? (
          <div className="flex flex-col items-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
            <p className="mt-3 text-sm text-zinc-400">Inapakia maelezo ya malipo...</p>
          </div>
        ) : purchase.status === 'PAID' ? (
          <div className="text-center space-y-4">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
            <h1 className="text-xl font-bold">Malipo Yamethibitishwa</h1>
            <p className={`text-sm ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>
              Video yako ya <span className="font-medium text-current">{purchase.videoTitle}</span> imefunguliwa.
            </p>
            <div
              className={`rounded-xl border p-3 text-xs ${
                isLight ? 'border-stone-200 bg-stone-50 text-stone-600' : 'border-white/10 bg-[#181c24] text-zinc-400'
              }`}
            >
              Hifadhi Namba ya Kumbukumbu: <strong className={isLight ? 'text-stone-900' : 'text-white'}>{purchase.reference}</strong>
            </div>
            <button
              type="button"
              onClick={() => router.push(`/${purchase.videoSlug}`)}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition-colors ${ctaClass}`}
            >
              Tazama Video Sasa <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : purchase.status === 'FAILED' || purchase.status === 'CANCELLED' ? (
          <div className="text-center space-y-4">
            <XCircle className="mx-auto h-12 w-12 text-red-400" />
            <h1 className="text-xl font-bold">Malipo Hayakukamilika</h1>
            <p className={`text-sm ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>
              Hakuna pesa iliyokatwa. Unaweza kujaribu tena.
            </p>
            <Link
              href={`/${purchase.videoSlug}`}
              className={`inline-flex w-full items-center justify-center rounded-full px-4 py-2.5 text-sm font-medium transition-colors ${ctaClass}`}
            >
              Rudi Kwenye Video
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <Clock className="h-8 w-8 text-blue-400 shrink-0" />
              <div>
                <h1 className="text-lg font-bold">Inasubiri PIN ya Simu</h1>
                <p className={`text-xs ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>
                  Kumbukumbu: {purchase.reference}
                </p>
              </div>
            </div>

            <div
              className={`rounded-xl border p-4 space-y-2 text-sm ${
                isLight ? 'border-stone-200 bg-stone-50' : 'border-white/10 bg-[#181c24]'
              }`}
            >
              <div className="flex justify-between gap-3">
                <span className={isLight ? 'text-stone-500' : 'text-zinc-400'}>Video</span>
                <span className="font-medium text-right">{purchase.videoTitle}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className={isLight ? 'text-stone-500' : 'text-zinc-400'}>Kiasi</span>
                <span className="font-bold">{formatTzs(purchase.amountTzs)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className={isLight ? 'text-stone-500' : 'text-zinc-400'}>Namba</span>
                <span className="font-medium">{purchase.buyerPhoneMasked}</span>
              </div>
            </div>

            <div
              className={`rounded-xl border p-3 text-xs leading-relaxed ${
                isLight ? 'border-blue-200 bg-blue-50 text-blue-900' : 'border-blue-500/25 bg-blue-500/10 text-blue-200'
              }`}
            >
              Angalia simu yako ({purchase.buyerPhoneMasked}) na uweke PIN kukamilisha malipo. Hakikisha una salio la
              ziada kidogo la makato ya mtandao. Ukurasa huu utajisasisha moja kwa moja.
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
  );

  if (platform) {
    return (
      <div className={`min-h-screen flex flex-col ${isLight ? 'bg-[#faf9f6] text-stone-900' : 'bg-[#07080c] text-white'}`}>
        <header className={`border-b px-4 sm:px-6 ${isLight ? 'border-stone-200 bg-[#faf9f6]' : 'border-white/10 bg-black/70'}`}>
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between">
            <Link
              href={`/${platform.slug}`}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ${
                isLight ? 'bg-stone-100 text-stone-800 hover:bg-stone-200' : 'bg-white/10 text-white hover:bg-white/15'
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {platform.name}
            </Link>
            <Link href="/access" className="text-xs font-medium opacity-75 hover:opacity-100">
              My Access
            </Link>
          </div>
        </header>
        {pageShell}
      </div>
    );
  }

  return (
    <>
      <Navbar />
      {pageShell}
      <Footer />
    </>
  );
}
