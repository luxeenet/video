import Link from 'next/link';
import { BRAND_NAME, BRAND_TAGLINE } from '@/lib/api';

export function Footer({
  brandName = BRAND_NAME,
  brandTagline = BRAND_TAGLINE,
}: {
  brandName?: string;
  brandTagline?: string;
}) {
  return (
    <footer className="mt-16 border-t border-gray-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-gray-900">{brandName}</p>
            <p className="mt-1 text-xs text-gray-500">{brandTagline}</p>
          </div>
          <nav className="flex flex-wrap gap-5 text-xs font-medium text-gray-600">
            <Link href="/browse" className="hover:text-gray-900">
              Browse
            </Link>
            <Link href="/categories" className="hover:text-gray-900">
              Categories
            </Link>
            <Link href="/access" className="hover:text-gray-900">
              Recover Access
            </Link>
          </nav>
        </div>
        <div className="mt-6 border-t border-gray-100 pt-4 text-xs text-gray-400">
          Pay-per-view streaming in TZS. No accounts or subscriptions required.
        </div>
      </div>
    </footer>
  );
}

