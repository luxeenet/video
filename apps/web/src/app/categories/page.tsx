import Link from 'next/link';
import type { Metadata } from 'next';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { apiFetch } from '@/lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Categories' };

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  videoCount: number;
}

export default async function CategoriesPage() {
  const res = await apiFetch<{ data: CategoryItem[] }>('/api/v1/categories', { isServer: true }).catch(() => ({
    data: [],
  }));

  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-xl font-bold text-gray-900">Categories</h1>
        <p className="mt-1 text-xs text-gray-500">Explore videos organized by topic and genre.</p>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {res.data.map((cat) => (
            <Link
              key={cat.id}
              href={`/category/${cat.slug}`}
              className="rounded-lg border border-gray-200 bg-white p-5 hover:border-blue-300 transition-colors"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-gray-900">{cat.name}</h2>
                <span className="rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                  {cat.videoCount}
                </span>
              </div>
              {cat.description && <p className="mt-2 text-xs text-gray-600">{cat.description}</p>}
            </Link>
          ))}
        </div>
      </main>
      <Footer />
    </>
  );
}

