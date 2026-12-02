'use client';

import { useEffect, useState } from 'react';
import { formatTzs } from '@ppv/shared';
import { AdminShell } from '../AdminShell';
import { apiFetch } from '@/lib/api';

interface TxnRow {
  id: string;
  provider: string;
  providerOrderId: string | null;
  providerTransId: string | null;
  amountTzs: number;
  status: string;
  createdAt: string;
  purchase: { reference: string; buyerPhone: string; video: { title: string } };
}

export default function AdminTransactionsPage() {
  const [items, setItems] = useState<TxnRow[]>([]);

  useEffect(() => {
    apiFetch<{ data: TxnRow[] }>('/api/v1/admin/transactions?limit=50')
      .then((res) => setItems(res.data))
      .catch(() => {});
  }, []);

  return (
    <AdminShell>
      <h1 className="text-xl font-bold text-gray-900">Payment Transactions</h1>

      <div className="mt-6 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Reference</th>
              <th className="px-4 py-3 font-medium">Provider</th>
              <th className="px-4 py-3 font-medium">Provider Order ID</th>
              <th className="px-4 py-3 font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-3 text-gray-500">{new Date(t.createdAt).toLocaleString()}</td>
                <td className="px-4 py-3 font-mono text-[11px]">{t.purchase.reference}</td>
                <td className="px-4 py-3">{t.provider}</td>
                <td className="px-4 py-3 font-mono text-[11px]">{t.providerOrderId || '—'}</td>
                <td className="px-4 py-3 font-semibold">{formatTzs(t.amountTzs)}</td>
                <td className="px-4 py-3">{t.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

