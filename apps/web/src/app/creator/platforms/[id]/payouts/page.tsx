'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Wallet, Loader2, CheckCircle2 } from 'lucide-react';
import { formatTzs } from '@ppv/shared';
import { CreatorShell } from '../../../CreatorShell';
import { apiFetch } from '@/lib/api';

interface WalletSummary {
  grossRevenueTzs: number;
  availableBalanceTzs: number;
  lockedOrWithdrawnTzs: number;
  commissionPercent: number;
}

interface WithdrawalItem {
  id: string;
  grossAmountTzs: number;
  commissionPercent: number;
  feeTzs: number;
  netAmountTzs: number;
  method: string;
  accountNumber: string;
  accountName: string;
  status: string;
  createdAt: string;
}

export default function CreatorPayoutsPage() {
  const { id: platformId } = useParams<{ id: string }>();
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);

  const [grossAmountTzs, setGrossAmountTzs] = useState('');
  const [method, setMethod] = useState<'M-Pesa' | 'Tigo Pesa' | 'Airtel Money' | 'Halopesa' | 'CRDB Bank' | 'NMB Bank'>('M-Pesa');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = () => {
    apiFetch<{ data: { wallet: WalletSummary; withdrawals: WithdrawalItem[] } }>(
      `/api/v1/creator/platforms/${platformId}/withdrawals`
    )
      .then((res) => {
        setWallet(res.data.wallet);
        setWithdrawals(res.data.withdrawals);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [platformId]);

  const parsedAmount = Math.max(0, parseInt(grossAmountTzs || '0', 10) || 0);
  const comm = wallet?.commissionPercent ?? 10;
  const estFee = Math.round((parsedAmount * comm) / 100);
  const estNet = Math.max(0, parsedAmount - estFee);
  const available = wallet?.availableBalanceTzs ?? 0;
  const exceedsBalance = parsedAmount > available;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMsg(null);
    try {
      await apiFetch(`/api/v1/creator/platforms/${platformId}/withdrawals`, {
        method: 'POST',
        body: JSON.stringify({
          grossAmountTzs: parsedAmount,
          method,
          accountNumber,
          accountName,
        }),
      });
      setGrossAmountTzs('');
      setMsg({ type: 'ok', text: 'Cash-out request submitted for review.' });
      load();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CreatorShell>
      <h1 className="text-xl font-bold text-white">Wallet & Cash Out</h1>
      <p className="mt-1 text-xs text-zinc-400">
        Request payouts to Mobile Money or Bank. Platform commission fee: {comm}%.
      </p>

      {wallet && (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-[#12151b] p-4">
            <p className="text-xs text-zinc-400">Available Balance</p>
            <p className="mt-1 text-xl font-bold text-emerald-400">{formatTzs(wallet.availableBalanceTzs)}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#12151b] p-4">
            <p className="text-xs text-zinc-400">Total Gross Sales</p>
            <p className="mt-1 text-xl font-bold text-white">{formatTzs(wallet.grossRevenueTzs)}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#12151b] p-4">
            <p className="text-xs text-zinc-400">Withdrawn / Pending</p>
            <p className="mt-1 text-xl font-bold text-zinc-300">{formatTzs(wallet.lockedOrWithdrawnTzs)}</p>
          </div>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form onSubmit={handleSubmit} className="lg:col-span-5 space-y-4 rounded-2xl border border-white/10 bg-[#12151b] p-6">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Wallet className="h-4 w-4 text-emerald-400" /> Request Cash Out
          </h2>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-zinc-300">Amount (TZS)</label>
              {available >= 1000 && (
                <button
                  type="button"
                  onClick={() => setGrossAmountTzs(String(available))}
                  className="text-[11px] font-semibold text-emerald-400 hover:underline"
                >
                  Withdraw Max ({formatTzs(available)})
                </button>
              )}
            </div>
            <input
              type="number"
              min={1000}
              max={available > 0 ? available : undefined}
              required
              value={grossAmountTzs}
              onChange={(e) => setGrossAmountTzs(e.target.value)}
              placeholder="Min 1,000 TZS"
              className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#181c24] px-3 text-sm text-white"
            />
            {exceedsBalance && (
              <p className="mt-1 text-[11px] text-red-400">
                Amount exceeds available balance ({formatTzs(available)}).
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">Payout Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as typeof method)}
              className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#181c24] px-3 text-sm text-white"
            >
              <option value="M-Pesa">M-Pesa</option>
              <option value="Tigo Pesa">Tigo Pesa</option>
              <option value="Airtel Money">Airtel Money</option>
              <option value="Halopesa">Halopesa</option>
              <option value="CRDB Bank">CRDB Bank</option>
              <option value="NMB Bank">NMB Bank</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">Phone / Bank Account Number</label>
            <input
              type="text"
              required
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="07XXXXXXXX or Account No."
              className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#181c24] px-3 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">Account Holder Name</label>
            <input
              type="text"
              required
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#181c24] px-3 text-sm text-white"
            />
          </div>

          {parsedAmount > 0 && (
            <div className="rounded-xl bg-[#181c24] p-3 text-xs space-y-1">
              <div className="flex justify-between text-zinc-400">
                <span>Commission ({comm}%)</span>
                <span>-{formatTzs(estFee)}</span>
              </div>
              <div className="flex justify-between font-bold text-emerald-400">
                <span>You Receive</span>
                <span>{formatTzs(estNet)}</span>
              </div>
            </div>
          )}

          {msg && (
            <div
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${
                msg.type === 'ok' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
              }`}
            >
              {msg.type === 'ok' && <CheckCircle2 className="h-4 w-4" />}
              {msg.text}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || exceedsBalance || parsedAmount < 1000}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Submit Cash-Out Request
          </button>
        </form>

        <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#12151b] overflow-hidden">
          <div className="border-b border-white/[0.08] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-white">Withdrawal History</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.08] bg-[#181c24] text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Destination</th>
                  <th className="px-4 py-3">Gross</th>
                  <th className="px-4 py-3">Fee</th>
                  <th className="px-4 py-3">Net Payout</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {withdrawals.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                      No cash-out requests yet.
                    </td>
                  </tr>
                ) : (
                  withdrawals.map((w) => {
                    const statusStyle =
                      w.status === 'PAID'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : w.status === 'APPROVED'
                          ? 'bg-blue-500/15 text-blue-300'
                          : w.status === 'REJECTED'
                            ? 'bg-red-500/15 text-red-300'
                            : 'bg-amber-500/15 text-amber-300';
                    return (
                      <tr key={w.id}>
                        <td className="px-4 py-3 text-zinc-400 whitespace-nowrap">
                          {new Date(w.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-zinc-200">
                          <div>{w.method}</div>
                          <div className="text-[11px] text-zinc-500">{w.accountNumber}</div>
                        </td>
                        <td className="px-4 py-3 text-zinc-300 whitespace-nowrap">{formatTzs(w.grossAmountTzs)}</td>
                        <td className="px-4 py-3 text-zinc-400 whitespace-nowrap">
                          -{formatTzs(w.feeTzs)} ({w.commissionPercent}%)
                        </td>
                        <td className="px-4 py-3 font-semibold text-white whitespace-nowrap">
                          {formatTzs(w.netAmountTzs)}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${statusStyle}`}>
                            {w.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </CreatorShell>
  );
}

