'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { AdminShell } from '../AdminShell';
import { apiFetch } from '@/lib/api';

interface PlatformRow {
  id: string;
  name: string;
  slug: string;
  templateId: string;
  isActive: boolean;
  createdAt: string;
  owner: { name: string; email: string };
  _count: { videos: number };
}

export default function AdminPlatformsPage() {
  const [items, setItems] = useState<PlatformRow[]>([]);

  const load = () => {
    apiFetch<{ data: PlatformRow[] }>('/api/v1/admin/platforms')
      .then((res) => setItems(res.data))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const toggleActive = async (row: PlatformRow) => {
    await apiFetch(`/api/v1/admin/platforms/${row.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !row.isActive }),
    });
    load();
  };

  return (
    <AdminShell>
      <h1 className="text-xl font-bold text-gray-900">Creator Platforms</h1>
      <p className="mt-1 text-xs text-gray-500">All creator-launched video platforms on this marketplace.</p>

      <div className="mt-6 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Platform</th>
              <th className="px-4 py-3 font-medium">Owner</th>
              <th className="px-4 py-3 font-medium">Template</th>
              <th className="px-4 py-3 font-medium">Videos</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3">
                  <div className="font-semibold text-gray-900">{p.name}</div>
                  <div className="text-[11px] text-gray-400">/{p.slug}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="text-gray-900">{p.owner.name}</div>
                  <div className="text-[11px] text-gray-400">{p.owner.email}</div>
                </td>
                <td className="px-4 py-3 font-mono text-[11px]">{p.templateId}</td>
                <td className="px-4 py-3">{p._count.videos}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      p.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {p.isActive ? 'Active' : 'Suspended'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                  <Link
                    href={`/${p.slug}`}
                    target="_blank"
                    className="inline-flex items-center rounded border border-gray-200 p-1 text-gray-600 hover:text-gray-900"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleActive(p)}
                    className="rounded border border-gray-200 px-2.5 py-1 text-[11px] font-medium hover:bg-gray-50"
                  >
                    {p.isActive ? 'Suspend' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

