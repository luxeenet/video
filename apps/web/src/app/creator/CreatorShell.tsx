'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutGrid, PlusCircle, LogOut, Loader2, Play } from 'lucide-react';
import { apiFetch, BRAND_NAME } from '@/lib/api';

interface CreatorUser {
  id: string;
  email: string;
  name: string;
}

export function CreatorShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [creator, setCreator] = useState<CreatorUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    apiFetch<{ data: CreatorUser }>('/api/v1/creator/auth/me')
      .then((res) => {
        setCreator(res.data);
        setChecking(false);
      })
      .catch(() => {
        router.replace('/creator/login');
      });
  }, [router]);

  const handleLogout = async () => {
    await apiFetch('/api/v1/creator/auth/logout', { method: 'POST' }).catch(() => {});
    router.replace('/creator/login');
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0d10]">
        <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d10] text-zinc-100 md:flex-row">
      <aside className="w-full border-b border-white/[0.08] bg-[#12151b] md:w-64 md:border-b-0 md:border-r shrink-0 flex flex-col">
        <div className="flex h-14 items-center justify-between border-b border-white/[0.08] px-4">
          <Link href="/" className="flex items-center gap-2 font-bold text-white text-sm">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600">
              <Play className="h-3.5 w-3.5 fill-current text-white" />
            </span>
            {BRAND_NAME} Studio
          </Link>
        </div>

        <nav className="flex flex-wrap gap-1 p-3 md:flex-col">
          <Link
            href="/creator/dashboard"
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              pathname === '/creator/dashboard'
                ? 'bg-blue-600/15 text-blue-400'
                : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            My Platforms
          </Link>
          <Link
            href="/creator/platforms/new"
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              pathname === '/creator/platforms/new'
                ? 'bg-blue-600/15 text-blue-400'
                : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
            }`}
          >
            <PlusCircle className="h-4 w-4" />
            Launch New Platform
          </Link>
        </nav>

        <div className="mt-auto border-t border-white/[0.08] p-4">
          <p className="truncate text-xs font-semibold text-white">{creator?.name}</p>
          <p className="truncate text-[11px] text-zinc-400">{creator?.email}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#181c24] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-[#222733]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-5 sm:p-8 max-w-6xl">{children}</main>
    </div>
  );
}

