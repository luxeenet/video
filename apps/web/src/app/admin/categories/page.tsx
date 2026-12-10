'use client';

import { useEffect, useState } from 'react';
import { AdminShell } from '../AdminShell';
import { apiFetch } from '@/lib/api';

interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  _count: { videos: number };
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const load = () => {
    apiFetch<{ data: Category[] }>('/api/v1/admin/categories')
      .then((res) => setCategories(res.data))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/v1/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    });
    setName('');
    setDescription('');
    load();
  };

  return (
    <AdminShell>
      <h1 className="text-xl font-bold text-gray-900">Categories</h1>

      <form onSubmit={handleCreate} className="mt-6 flex flex-wrap gap-3 rounded-lg border border-gray-200 bg-white p-4">
        <input
          type="text"
          required
          placeholder="Category name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-9 w-full sm:w-auto rounded-md border border-gray-300 px-3 text-xs"
        />
        <input
          type="text"
          placeholder="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="h-9 flex-1 min-w-[200px] rounded-md border border-gray-300 px-3 text-xs"
        />
        <button type="submit" className="h-9 rounded-md bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700">
          Add Category
        </button>
      </form>

      <div className="mt-6 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Slug</th>
              <th className="px-4 py-3 font-medium">Videos</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {categories.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-medium text-gray-900">{c.name}</td>
                <td className="px-4 py-3 text-gray-500">{c.slug}</td>
                <td className="px-4 py-3 text-gray-600">{c._count.videos}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

