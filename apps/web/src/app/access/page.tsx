'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2 } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch } from '@/lib/api';

export default function RecoverAccessPage() {
  const router = useRouter();
  const [reference, setReference] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ data: { accessUrl: string } }>('/api/v1/access/recover', {
        method: 'POST',
        body: JSON.stringify({ reference, buyerPhone: phone }),
      });
      router.push(res.data.accessUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to recover access');
      setLoading(false);
    }
  };

  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-white/10 bg-[#12151b] p-6 shadow-xl">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-blue-400" />
            <h1 className="text-lg font-bold text-white">Recover Purchased Access</h1>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Enter your Purchase Reference and the mobile number used at checkout to restore your viewing access.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="ref" className="block text-xs font-medium text-zinc-300">
                Purchase Reference
              </label>
              <input
                id="ref"
                type="text"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="PPV-20261202-ABCD1234"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#181c24] px-3 text-sm text-white placeholder-zinc-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="phone" className="block text-xs font-medium text-zinc-300">
                Payment Phone Number
              </label>
              <input
                id="phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0788 123 456"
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
              className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Restore Access
            </button>
          </form>
        </div>
      </main>
      <Footer />
    </>
  );
}
