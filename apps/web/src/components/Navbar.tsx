'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, X, Play, KeyRound } from 'lucide-react';
import { PwaHeaderActions } from '@/components/PwaManager';
import { BRAND_NAME } from '@/lib/api';

export function Navbar({
  brandName = BRAND_NAME,
  initialQuery = '',
}: {
  brandName?: string;
  initialQuery?: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      router.push('/');
      return;
    }
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#0b0d10]/95 backdrop-blur-md border-b border-white/[0.06]">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-3 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2 font-semibold text-white tracking-tight">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Play className="h-3.5 w-3.5 fill-current" />
          </span>
          <span className="hidden sm:inline text-sm font-bold">{brandName}</span>
        </Link>

        <form onSubmit={handleSearch} className="flex-1 max-w-xl mx-auto">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-zinc-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search videos..."
              aria-label="Search videos"
              className="h-9 w-full rounded-full border border-white/10 bg-[#181c24] pl-10 pr-9 text-sm text-zinc-100 placeholder-zinc-500 focus:border-blue-500/70 focus:bg-[#1c212b] focus:outline-none transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  router.push('/');
                }}
                aria-label="Clear search"
                className="absolute right-2.5 rounded-full p-0.5 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </form>

        <div className="flex shrink-0 items-center gap-2">
          <PwaHeaderActions />
          <Link
            href="/access"
            title="Recover Purchased Access"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-[#181c24] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#222733] transition-colors"
          >
            <KeyRound className="h-3.5 w-3.5 text-blue-400" />
            <span className="hidden sm:inline">My Access</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
