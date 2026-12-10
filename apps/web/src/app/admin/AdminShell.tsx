'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Film,
  Upload,
  FolderTree,
  CreditCard,
  Receipt,
  BarChart3,
  Settings,
  Users,
  ShieldAlert,
  LogOut,
  Loader2,
  Layers,
  Wallet,
  Menu,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

const NAV_ITEMS = [
  { href: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/platforms', label: 'Creator Platforms', icon: Layers },
  { href: '/admin/withdrawals', label: 'Withdrawals', icon: Wallet },
  { href: '/admin/videos', label: 'Videos', icon: Film },
  { href: '/admin/videos/upload', label: 'Upload Video', icon: Upload },
  { href: '/admin/categories', label: 'Categories', icon: FolderTree },
  { href: '/admin/purchases', label: 'Purchases', icon: Receipt },
  { href: '/admin/transactions', label: 'Transactions', icon: CreditCard },
  { href: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
  { href: '/admin/admin-users', label: 'Admin Users', icon: Users },
  { href: '/admin/audit-logs', label: 'Audit Logs', icon: ShieldAlert },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    apiFetch<{ data: AdminUser }>('/api/v1/admin/auth/me')
      .then((res) => {
        setAdmin(res.data);
        setChecking(false);
      })
      .catch(() => {
        router.replace('/admin/login');
      });
  }, [router]);

  const handleLogout = async () => {
    await apiFetch('/api/v1/admin/auth/logout', { method: 'POST' }).catch(() => {});
    router.replace('/admin/login');
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
      </div>
    );
  }

  const navLinks = (
    <nav className="flex-1 overflow-y-auto space-y-1 p-3">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href || (item.href !== '/admin/videos' && pathname.startsWith(item.href));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
              active ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  const userFooter = (
    <div className="border-t border-gray-200 p-3 mt-auto">
      <p className="truncate text-xs font-medium text-gray-900">{admin?.name}</p>
      <p className="truncate text-[11px] text-gray-500">{admin?.email}</p>
      <button
        type="button"
        onClick={handleLogout}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
      >
        <LogOut className="h-3.5 w-3.5" />
        Sign Out
      </button>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col md:flex-row bg-gray-50">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 md:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-gray-200 text-gray-700 hover:bg-gray-100"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/admin/dashboard" className="text-sm font-bold text-gray-900">
            Admin Console
          </Link>
        </div>
        <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
          {admin?.role}
        </span>
      </header>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-gray-200 px-4">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-gray-900">Admin Console</span>
                <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                  {admin?.role}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {navLinks}
            {userFooter}
          </aside>
        </div>
      )}

      {/* Desktop sticky sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-r md:border-gray-200 md:bg-white">
        <div className="flex h-14 items-center justify-between border-b border-gray-200 px-4 shrink-0">
          <Link href="/admin/dashboard" className="text-sm font-bold text-gray-900">
            Admin Console
          </Link>
          <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
            {admin?.role}
          </span>
        </div>
        {navLinks}
        {userFooter}
      </aside>

      <main className="flex-1 min-w-0 w-full p-4 sm:p-6 max-w-6xl">{children}</main>
    </div>
  );
}

