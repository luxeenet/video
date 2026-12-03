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
  onClose: () => void;
}

export function PurchaseModal({ videoId, videoTitle, priceTzs, onClose }: PurchaseModalProps) {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [buyerName, setBuyerName] = useState('');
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
          buyerName: buyerName.trim() || undefined,
        }),
      });

      if (purchaseRes.data.alreadyUnlocked) {
        router.refresh();
        onClose();
        return;
      }

      const reference = purchaseRes.data.reference;

      await apiFetch('/api/v1/payments/sonicpesa/initiate', {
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
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#12151b] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">Unlock & Watch Video</h2>
            <p className="mt-1 text-xs text-zinc-400 line-clamp-1">{videoTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-white/10 bg-[#181c24] p-3.5 flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">One-time Pay-Per-View</span>
          <span className="text-base font-bold text-white">{formatTzs(priceTzs)}</span>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="buyer-phone" className="block text-xs font-medium text-zinc-300">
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
                className="h-10 w-full rounded-lg border border-white/10 bg-[#181c24] pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500">
              M-Pesa, Tigo Pesa, Airtel Money & Halopesa via SonicPesa USSD Push.
            </p>
          </div>

          <div>
            <label htmlFor="buyer-name" className="block text-xs font-medium text-zinc-300">
              Your Name (Optional)
            </label>
            <input
              id="buyer-name"
              type="text"
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              placeholder="Optional"
              className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#181c24] px-3 text-sm text-white placeholder-zinc-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-60 transition-colors"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
            {loading ? 'Sending USSD Prompt...' : `Pay ${formatTzs(priceTzs)}`}
          </button>

          <p className="text-center text-[11px] text-zinc-500">
            No account required. Lifetime access for this video.
          </p>
        </form>
      </div>
    </div>
  );
}
