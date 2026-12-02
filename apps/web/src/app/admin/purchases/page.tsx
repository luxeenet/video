'use client';

import { useEffect, useState } from 'react';
import { formatTzs } from '@ppv/shared';
import { AdminShell } from '../AdminShell';
import { apiFetch } from '@/lib/api';

interface PurchaseRow {
  id: string;
  reference: string;
  amountTzs: number;
  status: string;
  buyerPhone: string;
  providerOrderId: string | null;
  createdAt: string;
  video: { title: string };
  entitlement: { status: string } | null;
}

export default function AdminPurchasesPage() {
  const [items, setItems] = useState<PurchaseRow[]>([]);

  const load = () => {
    apiFetch<{ data: PurchaseRow[] }>('/api/v1/admin/purchases?limit=50')
      .then((res) => setItems(res.data))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleRevoke = async (id: string) => {
    if (!confirm('Revoke entitlement and mark purchase REFUNDED?')) return;
    await apiFetch(`/api/v1/admin/purchases/${id}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Admin refund/revocation' }),
    });
    load();
  };

  return (
    <AdminShell>
      <h1 className="text-xl font-bold text-gray-900">Purchases & Entitlements</h1>

      <div className="mt-6 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Reference</th>
              <th className="px-4 py-3 font-medium">Video</th>
              <th className="px-4 py-3 font-medium">Phone</th>
              <th className="px-4 py-3 font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Entitlement</th>
              <th className="px-4 py-3 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-mono text-[11px]">{p.reference}</td>
                <td className="px-4 py-3 font-medium text-gray-900">{p.video.title}</td>
                <td className="px-4 py-3 text-gray-600">{p.buyerPhone}</td>
                <td className="px-4 py-3 font-semibold">{formatTzs(p.amountTzs)}</td>
                <td className="px-4 py-3">{p.status}</td>
                <td className="px-4 py-3">{p.entitlement?.status || '—'}</td>
                <td className="px-4 py-3 text-right">
                  {p.entitlement?.status === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(p.id)}
                      className="rounded border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                    >
                      Revoke
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

