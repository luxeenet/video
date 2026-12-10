'use client';

import { useEffect, useState } from 'react';
import { formatTzs } from '@ppv/shared';
import { AdminShell } from '../AdminShell';
import { apiFetch } from '@/lib/api';

interface DashboardData {
  totalVideos: number;
  publishedVideos: number;
  totalViews: number;
  totalPurchases: number;
  verifiedRevenueTzs: number;
  todaySalesTzs: number;
  todaySalesCount: number;
  pendingPayments: number;
  failedPayments: number;
  mostViewedVideos: Array<{ id: string; title: string; viewCount: number }>;
  highestRevenueVideos: Array<{ videoId: string; title: string; revenueTzs: number; purchaseCount: number }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    apiFetch<{ data: DashboardData }>('/api/v1/admin/dashboard')
      .then((res) => setData(res.data))
      .catch(() => {});
  }, []);

  const stats = data
    ? [
        { label: 'Verified Revenue', value: formatTzs(data.verifiedRevenueTzs) },
        { label: "Today's Sales", value: `${formatTzs(data.todaySalesTzs)} (${data.todaySalesCount})` },
        { label: 'Total Purchases', value: String(data.totalPurchases) },
        { label: 'Published / Total Videos', value: `${data.publishedVideos} / ${data.totalVideos}` },
        { label: 'Total Views', value: data.totalViews.toLocaleString() },
        { label: 'Pending Payments', value: String(data.pendingPayments) },
        { label: 'Failed / Cancelled', value: String(data.failedPayments) },
      ]
    : [];

  return (
    <AdminShell>
      <h1 className="text-xl font-bold text-gray-900">Dashboard</h1>
      <p className="mt-1 text-xs text-gray-500">Live platform metrics from PostgreSQL.</p>

      {!data ? (
        <div className="mt-6 text-sm text-gray-500">Loading metrics...</div>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="rounded-lg border border-gray-200 bg-white p-3.5 sm:p-4">
                <p className="text-[11px] sm:text-xs font-medium text-gray-500">{s.label}</p>
                <p className="mt-1 sm:mt-1.5 text-sm sm:text-lg font-bold text-gray-900 break-words">{s.value}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 sm:mt-8 grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-gray-200 bg-white p-4 sm:p-5">
              <h2 className="text-sm font-semibold text-gray-900">Most Viewed Videos</h2>
              <div className="mt-3 divide-y divide-gray-100 text-xs">
                {data.mostViewedVideos.length === 0 ? (
                  <p className="py-4 text-gray-400">No data yet.</p>
                ) : (
                  data.mostViewedVideos.map((v) => (
                    <div key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="font-medium text-gray-800 truncate">{v.title}</span>
                      <span className="shrink-0 tabular-nums text-gray-500">{v.viewCount.toLocaleString()} views</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-4 sm:p-5">
              <h2 className="text-sm font-semibold text-gray-900">Highest Revenue Videos</h2>
              <div className="mt-3 divide-y divide-gray-100 text-xs">
                {data.highestRevenueVideos.length === 0 ? (
                  <p className="py-4 text-gray-400">No paid purchases yet.</p>
                ) : (
                  data.highestRevenueVideos.map((v) => (
                    <div key={v.videoId} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="font-medium text-gray-800 truncate">{v.title}</span>
                      <span className="shrink-0 tabular-nums font-semibold text-gray-900">
                        {formatTzs(v.revenueTzs)} ({v.purchaseCount})
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </AdminShell>
  );
}

