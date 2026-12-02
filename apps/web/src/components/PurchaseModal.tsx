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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Unlock & Watch Video</h2>
            <p className="mt-1 text-xs text-gray-500 line-clamp-1">{videoTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-md border border-gray-200 bg-gray-50 p-3 flex items-center justify-between">
          <span className="text-xs font-medium text-gray-600">One-time Pay-Per-View</span>
          <span className="text-base font-bold text-gray-900">{formatTzs(priceTzs)}</span>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="buyer-phone" className="block text-xs font-medium text-gray-700">
              Mobile Money Number (Tanzania)
            </label>
            <div className="relative mt-1">
              <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                id="buyer-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0788 123 456"
                className="h-10 w-full rounded-md border border-gray-300 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <p className="mt-1 text-[11px] text-gray-500">
              Supports M-Pesa, Tigo Pesa, Airtel Money & Halopesa via SonicPesa USSD Push.
            </p>
          </div>

          <div>
            <label htmlFor="buyer-name" className="block text-xs font-medium text-gray-700">
              Your Name (Optional)
            </label>
            <input
              id="buyer-name"
              type="text"
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              placeholder="Optional"
              className="mt-1 h-10 w-full rounded-md border border-gray-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
            {loading ? 'Sending USSD Prompt...' : `Pay ${formatTzs(priceTzs)}`}
          </button>

          <p className="text-center text-[11px] text-gray-500">
            No account required. Lifetime access for this video.
          </p>
        </form>
      </div>
    </div>
  );
}

