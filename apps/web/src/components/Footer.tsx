import Link from 'next/link';
import { BRAND_NAME } from '@/lib/api';

export function Footer({ brandName = BRAND_NAME }: { brandName?: string; brandTagline?: string }) {
  return (
    <footer className="mt-12 border-t border-white/[0.06] bg-[#0b0d10]">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-xs text-zinc-500">
          © {new Date().getFullYear()} {brandName} • Pay-Per-View Streaming
        </p>
        <nav className="flex flex-wrap gap-5 text-xs font-medium text-zinc-400">
          <Link href="/" className="hover:text-white transition-colors">
            Home
          </Link>
          <Link href="/browse" className="hover:text-white transition-colors">
            Browse
          </Link>
          <Link href="/categories" className="hover:text-white transition-colors">
            Categories
          </Link>
          <Link href="/access" className="hover:text-white transition-colors">
            Recover Access
          </Link>
        </nav>
      </div>
    </footer>
  );
}
