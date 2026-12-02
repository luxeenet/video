'use client';

import { useEffect, useState } from 'react';
import { formatTzs } from '@ppv/shared';
import { AdminShell } from '../AdminShell';
import { apiFetch } from '@/lib/api';

interface DailyRow {
  date: string;
  revenueTzs: number;
  purchases: number;
  views: number;
}

export default function AdminAnalyticsPage() {
  const [daily, setDaily] = useState<DailyRow[]>([]);

  useEffect(() => {
    apiFetch<{ data: { daily: DailyRow[] } }>('/api/v1/admin/analytics')
      .then((res) => setDaily(res.data.daily))
      .catch(() => {});
  }, []);

  return (
    <AdminShell>
      <h1 className="text-xl font-bold text-gray-900">Analytics (Last 14 Days)</h1>
      <p className="mt-1 text-xs text-gray-500">Verified daily revenue, paid purchases, and video views.</p>

      <div className="mt-6 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Views</th>
              <th className="px-4 py-3 font-medium">Paid Purchases</th>
              <th className="px-4 py-3 font-medium">Revenue (TZS)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {daily.map((row) => (
              <tr key={row.date}>
                <td className="px-4 py-3 font-medium text-gray-900">{row.date}</td>
                <td className="px-4 py-3 tabular-nums">{row.views}</td>
                <td className="px-4 py-3 tabular-nums">{row.purchases}</td>
                <td className="px-4 py-3 font-semibold tabular-nums">{formatTzs(row.revenueTzs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

