"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { CREATOR_NAV_ITEMS } from "@/lib/creator";

interface EarningsSummary {
  estimatedEarnings: number;
  confirmedEarnings: number;
  totalPaidOut: number;
  pendingPayouts: number;
  availableBalance: number;
}

interface CommissionItem {
  id: string;
  amount: string;
  currency: string;
  status: string;
  createdAt: string;
  transaction: {
    externalOrderId: string;
    orderAmount: string;
    currency: string;
    brand: { companyName: string };
  };
}

interface PayoutItem {
  id: string;
  amount: string;
  currency: string;
  status: string;
  paymentMethod: string;
  referenceId: string | null;
  processedAt: string | null;
  createdAt: string;
}

export default function CreatorEarningsPage() {
  const { user, apiRequest } = useAuth();
  const [summary, setSummary] = useState<EarningsSummary>({
    estimatedEarnings: 0,
    confirmedEarnings: 0,
    totalPaidOut: 0,
    pendingPayouts: 0,
    availableBalance: 0,
  });
  const [commissions, setCommissions] = useState<CommissionItem[]>([]);
  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("UPI / Bank Transfer");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadEarnings = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{
        summary: EarningsSummary;
        commissions: CommissionItem[];
        payouts: PayoutItem[];
      }>("/api/creator/earnings");
      setSummary(res.summary);
      setCommissions(res.commissions);
      setPayouts(res.payouts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load earnings");
    }
  }, [user, apiRequest]);

  useEffect(() => {
    loadEarnings();
  }, [loadEarnings]);

  const handleRequestPayout = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await apiRequest("/api/creator/payouts", {
        method: "POST",
        body: JSON.stringify({
          amount: Number(amount),
          paymentMethod,
          currency: "USD",
        }),
      });
      setAmount("");
      setMessage("Payout request submitted for admin processing.");
      await loadEarnings();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to request payout");
    }
  };

  const handleDownloadStatement = () => {
    const rows = [
      ["Type", "Reference", "Status", "Amount", "Currency", "Date"],
      ...commissions.map((c) => [
        "Commission",
        `${c.transaction.brand.companyName} (${c.transaction.externalOrderId})`,
        c.status,
        Number(c.amount).toFixed(2),
        c.currency,
        c.createdAt,
      ]),
      ...payouts.map((p) => [
        "Payout",
        p.referenceId || p.paymentMethod,
        p.status,
        Number(p.amount).toFixed(2),
        p.currency,
        p.processedAt || p.createdAt,
      ]),
    ];

    const csv = rows.map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `influencer-io-statement-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      role="CREATOR"
      title="Earnings & Payouts"
      subtitle="Track estimated vs. confirmed commissions, request withdrawals, and download statements."
      navItems={CREATOR_NAV_ITEMS}
    >
      <div className="flex justify-end mb-4">
        <button
          onClick={handleDownloadStatement}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition"
        >
          <Download className="h-3.5 w-3.5" />
          Download Statement (CSV)
        </button>
      </div>

      {message && (
        <div className="mb-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <div className="rounded-xl border border-emerald-500/30 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Available Balance</p>
          <p className="text-2xl font-bold text-emerald-400 mt-1">${summary.availableBalance.toFixed(2)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Estimated (Pending)</p>
          <p className="text-2xl font-bold text-amber-300 mt-1">${summary.estimatedEarnings.toFixed(2)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Confirmed Lifetime</p>
          <p className="text-2xl font-bold text-white mt-1">${summary.confirmedEarnings.toFixed(2)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Total Paid Out</p>
          <p className="text-2xl font-bold text-white mt-1">${summary.totalPaidOut.toFixed(2)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <h2 className="text-base font-semibold text-white mb-4">Request Payout</h2>
          <form onSubmit={handleRequestPayout} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Amount (USD, min $10)</label>
              <input
                type="number"
                step="0.01"
                min={10}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="50.00"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="UPI / Bank Transfer">UPI / Bank Transfer</option>
                <option value="Stripe Connect">Stripe Connect</option>
                <option value="PayPal">PayPal</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={summary.availableBalance < 10}
              className="w-full py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-500 disabled:opacity-50 transition"
            >
              Submit Payout Request
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="text-base font-semibold text-white mb-4">Payout History ({payouts.length})</h2>
            {payouts.length === 0 ? (
              <p className="text-sm text-slate-400">No payout requests yet.</p>
            ) : (
              <div className="space-y-2.5">
                {payouts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm border-b border-slate-800 pb-2">
                    <div>
                      <p className="font-medium text-white">
                        {p.currency} {Number(p.amount).toFixed(2)} · {p.paymentMethod}
                      </p>
                      <p className="text-xs text-slate-400">
                        {p.referenceId ? `Ref: ${p.referenceId}` : `Requested ${p.createdAt.slice(0, 10)}`}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full border border-slate-700 text-[10px] font-semibold text-slate-200">
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="text-base font-semibold text-white mb-4">Commission Ledger ({commissions.length})</h2>
            {commissions.length === 0 ? (
              <p className="text-sm text-slate-400">No commissions recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {commissions.map((c) => (
                  <div key={c.id} className="flex items-center justify-between text-sm border-b border-slate-800 pb-2">
                    <div>
                      <p className="font-medium text-white">
                        {c.transaction.brand.companyName} · {c.transaction.externalOrderId}
                      </p>
                      <p className="text-xs text-slate-400">
                        Order: {c.transaction.currency} {Number(c.transaction.orderAmount).toFixed(2)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-emerald-300">${Number(c.amount).toFixed(2)}</p>
                      <p className="text-[10px] text-slate-400">{c.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
