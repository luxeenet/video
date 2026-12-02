'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, Menu, X, Play, KeyRound } from 'lucide-react';
import { BRAND_NAME } from '@/lib/api';

export function Navbar({ brandName = BRAND_NAME }: { brandName?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setMobileOpen(false);
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 font-semibold text-gray-900 tracking-tight">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-white">
              <Play className="h-3.5 w-3.5 fill-current" />
            </span>
            <span className="text-base">{brandName}</span>
          </Link>

          <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-gray-600">
            <Link href="/browse" className="hover:text-gray-900 transition-colors">
              Browse
            </Link>
            <Link href="/categories" className="hover:text-gray-900 transition-colors">
              Categories
            </Link>
            <Link href="/access" className="hover:text-gray-900 transition-colors">
              Recover Access
            </Link>
          </nav>
        </div>

        <form onSubmit={handleSearch} className="hidden sm:flex flex-1 max-w-sm items-center">
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search videos..."
              aria-label="Search videos"
              className="h-9 w-full rounded-md border border-gray-200 bg-gray-50 pl-9 pr-3 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </form>

        <div className="flex items-center gap-2">
          <Link
            href="/access"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <KeyRound className="h-3.5 w-3.5 text-gray-500" />
            My Purchases
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle navigation menu"
            className="inline-flex md:hidden items-center justify-center rounded-md p-2 text-gray-600 hover:bg-gray-100"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-gray-200 bg-white px-4 py-3 md:hidden space-y-3">
          <form onSubmit={handleSearch}>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search videos..."
                className="h-9 w-full rounded-md border border-gray-200 bg-gray-50 pl-9 pr-3 text-sm"
              />
            </div>
          </form>
          <nav className="flex flex-col gap-2 text-sm font-medium text-gray-700">
            <Link href="/browse" onClick={() => setMobileOpen(false)} className="py-1.5">
              Browse Videos
            </Link>
            <Link href="/categories" onClick={() => setMobileOpen(false)} className="py-1.5">
              Categories
            </Link>
            <Link href="/access" onClick={() => setMobileOpen(false)} className="py-1.5">
              Recover Purchased Access
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}

