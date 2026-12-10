'use client';

import { useEffect, useState } from 'react';
import { AdminShell } from '../AdminShell';
import { apiFetch } from '@/lib/api';

interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'EDITOR' | 'ADMIN' | 'SUPER_ADMIN'>('EDITOR');
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    apiFetch<{ data: AdminUserRow[] }>('/api/v1/admin/admin-users')
      .then((res) => setUsers(res.data))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/admin/admin-users', {
        method: 'POST',
        body: JSON.stringify({ email, name, password, role }),
      });
      setEmail('');
      setName('');
      setPassword('');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create admin user');
    }
  };

  return (
    <AdminShell>
      <h1 className="text-xl font-bold text-gray-900">Admin Users</h1>

      <form onSubmit={handleCreate} className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 rounded-lg border border-gray-200 bg-white p-4">
        <input
          type="text"
          required
          placeholder="Full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-9 rounded-md border border-gray-300 px-3 text-xs"
        />
        <input
          type="email"
          required
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-9 rounded-md border border-gray-300 px-3 text-xs"
        />
        <input
          type="password"
          required
          minLength={10}
          placeholder="Password (10+ chars)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-9 rounded-md border border-gray-300 px-3 text-xs"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as 'EDITOR' | 'ADMIN' | 'SUPER_ADMIN')}
          className="h-9 rounded-md border border-gray-300 px-2 text-xs"
        >
          <option value="EDITOR">EDITOR</option>
          <option value="ADMIN">ADMIN</option>
          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
        </select>
        <button type="submit" className="h-9 rounded-md bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-700">
          Create Admin
        </button>
      </form>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

      <div className="mt-6 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Active</th>
              <th className="px-4 py-3 font-medium">Last Login</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3 font-medium text-gray-900">{u.name}</td>
                <td className="px-4 py-3 text-gray-600">{u.email}</td>
                <td className="px-4 py-3">{u.role}</td>
                <td className="px-4 py-3">{u.isActive ? 'Yes' : 'Disabled'}</td>
                <td className="px-4 py-3 text-gray-500">
                  {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

