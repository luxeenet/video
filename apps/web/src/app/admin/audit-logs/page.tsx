'use client';

import { useEffect, useState } from 'react';
import { AdminShell } from '../AdminShell';
import { apiFetch } from '@/lib/api';

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  createdAt: string;
  admin: { name: string; email: string } | null;
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);

  useEffect(() => {
    apiFetch<{ data: AuditRow[] }>('/api/v1/admin/audit-logs?limit=50')
      .then((res) => setLogs(res.data))
      .catch(() => {});
  }, []);

  return (
    <AdminShell>
      <h1 className="text-xl font-bold text-gray-900">Audit Logs</h1>

      <div className="mt-6 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Time</th>
              <th className="px-4 py-3 font-medium">Admin</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Entity</th>
              <th className="px-4 py-3 font-medium">IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-3 text-gray-500">{new Date(l.createdAt).toLocaleString()}</td>
                <td className="px-4 py-3">{l.admin?.email || 'System'}</td>
                <td className="px-4 py-3 font-mono text-[11px]">{l.action}</td>
                <td className="px-4 py-3">
                  {l.entityType} {l.entityId ? `(${l.entityId.slice(0, 8)})` : ''}
                </td>
                <td className="px-4 py-3 text-gray-500">{l.ipAddress || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

