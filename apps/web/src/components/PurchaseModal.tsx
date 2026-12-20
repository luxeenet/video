'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Loader2, X, Smartphone } from 'lucide-react';
import { formatTzs } from '@ppv/shared';
import { apiFetch } from '@/lib/api';

interface PurchaseModalProps {
  videoId: string;
  videoTitle: string;
  priceTzs: number;
  templateId?: string | null;
  onClose: () => void;
}

function getModalCtaClass(templateId?: string | null): string {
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

export function PurchaseModal({ videoId, videoTitle, priceTzs, templateId, onClose }: PurchaseModalProps) {
  const isLight = templateId === 'minimal-grid';
  const ctaClass = getModalCtaClass(templateId);
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const purchaseRes = await apiFetch<{
        data: { alreadyUnlocked?: boolean; reference: string; videoSlug: string };
      }>('/api/v1/purchases', {
        method: 'POST',
        body: JSON.stringify({
          videoId,
          buyerPhone: phone,
        }),
      });

      if (purchaseRes.data.alreadyUnlocked) {
        router.refresh();
        onClose();
        return;
      }

      const reference = purchaseRes.data.reference;

      await apiFetch('/api/v1/payments/initiate', {
        method: 'POST',
        body: JSON.stringify({
          purchaseReference: reference,
          buyerPhone: phone,
        }),
      });

      router.push(`/checkout/${reference}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate payment');
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div
        className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl ${
          isLight ? 'border-stone-200 bg-white text-stone-900' : 'border-white/10 bg-[#12151b] text-white'
        }`}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className={`text-base font-semibold ${isLight ? 'text-stone-900' : 'text-white'}`}>
              Unlock & Watch Video
            </h2>
            <p className={`mt-1 text-xs line-clamp-1 ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>
              {videoTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`rounded-full p-1 ${isLight ? 'text-stone-400 hover:bg-stone-100 hover:text-stone-900' : 'text-zinc-400 hover:bg-white/10 hover:text-white'}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className={`mt-4 rounded-xl border p-3.5 flex items-center justify-between ${
            isLight ? 'border-stone-200 bg-stone-50' : 'border-white/10 bg-[#181c24]'
          }`}
        >
          <span className={`text-xs font-medium ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>Bei ya Video</span>
          <span className={`text-base font-bold ${isLight ? 'text-stone-900' : 'text-white'}`}>{formatTzs(priceTzs)}</span>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="buyer-phone" className={`block text-xs font-medium ${isLight ? 'text-stone-700' : 'text-zinc-300'}`}>
              Mobile Money Number (Tanzania)
            </label>
            <div className="relative mt-1.5">
              <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                id="buyer-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0788 123 456"
                className={`h-10 w-full rounded-lg border pl-9 pr-3 text-sm focus:outline-none ${
                  isLight
                    ? 'border-stone-300 bg-white text-stone-900 placeholder-stone-400 focus:border-stone-900'
                    : 'border-white/10 bg-[#181c24] text-white placeholder-zinc-500 focus:border-blue-500'
                }`}
              />
            </div>
            <p className={`mt-1.5 text-[11px] ${isLight ? 'text-stone-500' : 'text-zinc-500'}`}>
              Supports M-Pesa, Tigo Pesa, Airtel Money & Halopesa (USSD Push).
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`flex h-10 w-full items-center justify-center gap-2 rounded-full text-sm font-medium disabled:opacity-60 transition-colors ${ctaClass}`}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
            {loading ? 'Inatuma...' : `Lipia ${formatTzs(priceTzs)}`}
          </button>

          <p className="text-center text-[11px] text-zinc-500">
            No account required. Lifetime access for this video.
          </p>
        </form>
      </div>
    </div>
  );
}
