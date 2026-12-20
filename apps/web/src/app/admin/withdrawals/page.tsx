'use client';

import { useEffect, useState } from 'react';
import { formatTzs } from '@ppv/shared';
import { AdminShell } from '../AdminShell';
import { apiFetch } from '@/lib/api';

interface WithdrawalRow {
  id: string;
  grossAmountTzs: number;
  commissionPercent: number;
  feeTzs: number;
  netAmountTzs: number;
  method: string;
  accountNumber: string;
  accountName: string;
  status: 'PENDING' | 'APPROVED' | 'PAID' | 'REJECTED';
  createdAt: string;
  platform: { name: string; slug: string };
  creator: { name: string; email: string };
}

export default function AdminWithdrawalsPage() {
  const [items, setItems] = useState<WithdrawalRow[]>([]);

  const load = () => {
    apiFetch<{ data: WithdrawalRow[] }>('/api/v1/admin/withdrawals')
      .then((res) => setItems(res.data))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const processWithdrawal = async (id: string, action: 'APPROVE' | 'MARK_PAID' | 'REJECT') => {
    await apiFetch(`/api/v1/admin/withdrawals/${id}/process`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    load();
  };

  const pendingItems = items.filter((w) => w.status === 'PENDING' || w.status === 'APPROVED');
  const paidItems = items.filter((w) => w.status === 'PAID');
  const pendingNetTotal = pendingItems.reduce((sum, w) => sum + w.netAmountTzs, 0);
  const paidNetTotal = paidItems.reduce((sum, w) => sum + w.netAmountTzs, 0);
  const totalCommissionEarned = paidItems.reduce((sum, w) => sum + w.feeTzs, 0);

  return (
    <AdminShell>
      <h1 className="text-xl font-bold text-gray-900">Creator Withdrawal Requests</h1>
      <p className="mt-1 text-xs text-gray-500">Review creator cash-out requests, commission fees, and payouts.</p>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-gray-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-gray-500">Pending Queue</p>
          <p className="mt-1 text-lg font-bold text-amber-600">{pendingItems.length}</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-gray-500">Pending Net Payout</p>
          <p className="mt-1 text-lg font-bold text-gray-900">{formatTzs(pendingNetTotal)}</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-gray-500">Total Paid Out</p>
          <p className="mt-1 text-lg font-bold text-emerald-700">{formatTzs(paidNetTotal)}</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-gray-500">Commission Earned</p>
          <p className="mt-1 text-lg font-bold text-blue-700">{formatTzs(totalCommissionEarned)}</p>
        </div>
      </div>

      <div className="mt-6 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Platform / Creator</th>
              <th className="px-4 py-3 font-medium">Destination</th>
              <th className="px-4 py-3 font-medium">Gross</th>
              <th className="px-4 py-3 font-medium">Fee</th>
              <th className="px-4 py-3 font-medium">Net Payout</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                  No withdrawal requests yet.
                </td>
              </tr>
            ) : (
              items.map((w) => (
                <tr key={w.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-gray-900">{w.platform.name}</div>
                    <div className="text-[11px] text-gray-400">{w.creator.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-800">{w.method}</div>
                    <div className="text-[11px] text-gray-500">
                      {w.accountNumber} • {w.accountName}
                    </div>
                  </td>
                  <td className="px-4 py-3">{formatTzs(w.grossAmountTzs)}</td>
                  <td className="px-4 py-3 text-gray-500">
                    {formatTzs(w.feeTzs)} ({w.commissionPercent}%)
                  </td>
                  <td className="px-4 py-3 font-bold text-gray-900">{formatTzs(w.netAmountTzs)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                        w.status === 'PAID'
                          ? 'bg-emerald-50 text-emerald-700'
                          : w.status === 'APPROVED'
                            ? 'bg-blue-50 text-blue-700'
                            : w.status === 'REJECTED'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {w.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                    {w.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => processWithdrawal(w.id, 'APPROVE')}
                        className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                      >
                        Approve
                      </button>
                    )}
                    {(w.status === 'PENDING' || w.status === 'APPROVED') && (
                      <>
                        <button
                          type="button"
                          onClick={() => processWithdrawal(w.id, 'MARK_PAID')}
                          className="rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          Mark Paid
                        </button>
                        <button
                          type="button"
                          onClick={() => processWithdrawal(w.id, 'REJECT')}
                          className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

