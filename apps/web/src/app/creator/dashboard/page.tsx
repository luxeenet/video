'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, ExternalLink, Settings, Wallet, Film } from 'lucide-react';
import { formatTzs } from '@ppv/shared';
import { CreatorShell } from '../CreatorShell';
import { apiFetch } from '@/lib/api';

interface CreatorPlatform {
  id: string;
  name: string;
  slug: string;
  templateId: string;
  isActive: boolean;
  videoCount: number;
  grossRevenueTzs: number;
  availableBalanceTzs: number;
}

export default function CreatorDashboardPage() {
  const [platforms, setPlatforms] = useState<CreatorPlatform[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ data: CreatorPlatform[] }>('/api/v1/creator/platforms')
      .then((res) => setPlatforms(res.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <CreatorShell>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">My Video Platforms</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Create and manage multiple video platforms. Payments and streaming storage are built in.
          </p>
        </div>
        <Link
          href="/creator/platforms/new"
          className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" />
          Launch New Platform
        </Link>
      </div>

      {loading ? (
        <p className="mt-8 text-sm text-zinc-400">Loading your platforms...</p>
      ) : platforms.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-white/10 bg-[#12151b] p-10 text-center">
          <p className="text-sm font-semibold text-white">You haven&apos;t launched a platform yet</p>
          <p className="mt-1 text-xs text-zinc-400">Pick a template and launch your own video storefront in seconds.</p>
          <Link
            href="/creator/platforms/new"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2.5 text-xs font-medium text-white hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Launch First Platform
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {platforms.map((p) => (
            <div key={p.id} className="rounded-2xl border border-white/10 bg-[#12151b] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white">{p.name}</h2>
                  <p className="text-xs text-blue-400 font-mono">/{p.slug}</p>
                </div>
                <span className="rounded-full border border-white/10 bg-[#181c24] px-2.5 py-0.5 text-[11px] text-zinc-300">
                  {p.templateId}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#181c24] p-3 text-xs">
                <div>
                  <span className="text-zinc-500 block">Videos</span>
                  <span className="font-semibold text-white flex items-center gap-1 mt-0.5">
                    <Film className="h-3.5 w-3.5 text-zinc-400" /> {p.videoCount}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Gross Sales</span>
                  <span className="font-semibold text-white mt-0.5 block">{formatTzs(p.grossRevenueTzs)}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Available</span>
                  <span className="font-semibold text-emerald-400 mt-0.5 block">
                    {formatTzs(p.availableBalanceTzs)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/creator/platforms/${p.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
                >
                  <Settings className="h-3.5 w-3.5" />
                  Manage Platform
                </Link>
                <Link
                  href={`/creator/platforms/${p.id}/payouts`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#181c24] px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#222733]"
                >
                  <Wallet className="h-3.5 w-3.5 text-emerald-400" />
                  Cash Out
                </Link>
                <Link
                  href={`/${p.slug}`}
                  target="_blank"
                  className="ml-auto inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white"
                >
                  Live <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </CreatorShell>
  );
}

