"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { ADMIN_NAV_ITEMS } from "@/lib/admin";

interface AdminTransaction {
  id: string;
  externalOrderId: string;
  orderAmount: string;
  currency: string;
  status: string;
  brand: { companyName: string };
  affiliateLink: {
    shortCode: string;
    creator: { name: string; email: string };
    product: { title: string };
  } | null;
  commission: {
    id: string;
    amount: string;
    status: string;
  } | null;
}

export default function AdminTransactionsPage() {
  const { user, apiRequest } = useAuth();
  const [transactions, setTransactions] = useState<AdminTransaction[]>([]);
  const [shortCodes, setShortCodes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const loadTransactions = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ transactions: AdminTransaction[] }>("/api/admin/transactions");
      setTransactions(res.transactions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transactions");
    }
  }, [user, apiRequest]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const handleReconcile = async (txId: string) => {
    setError(null);
    try {
      await apiRequest(`/api/admin/transactions/${txId}/reconcile`, {
        method: "POST",
        body: JSON.stringify({ shortCode: shortCodes[txId] ?? "" }),
      });
      await loadTransactions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reconciliation failed");
    }
  };

  const handleReviewCommission = async (
    commissionId: string,
    status: "CONFIRMED" | "REVERSED" | "DISPUTED"
  ) => {
    setError(null);
    try {
      await apiRequest(`/api/admin/commissions/${commissionId}/review`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadTransactions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Commission review failed");
    }
  };

  return (
    <AppShell
      role="ADMIN"
      title="Transactions & Commission Confirmation"
      subtitle="Reconcile unmatched brand sales and confirm, dispute, or reverse creator commissions."
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {transactions.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-400">
          No brand sales transactions uploaded yet.
        </div>
      ) : (
        <div className="space-y-4">
          {transactions.map((tx) => (
            <div key={tx.id} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">
                    {tx.externalOrderId} · {tx.brand.companyName} · {tx.currency}{" "}
                    {Number(tx.orderAmount).toFixed(2)}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {tx.affiliateLink
                      ? `Creator: ${tx.affiliateLink.creator.name} · Product: ${tx.affiliateLink.product.title} (/r/${tx.affiliateLink.shortCode})`
                      : "Unmatched transaction"}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full border border-slate-700 text-[10px] font-semibold text-slate-200 self-start">
                  {tx.status}
                </span>
              </div>

              {!tx.affiliateLink && (
                <div className="flex gap-2 pt-2 border-t border-slate-800">
                  <input
                    type="text"
                    placeholder="Enter Affiliate Short Code"
                    value={shortCodes[tx.id] ?? ""}
                    onChange={(e) => setShortCodes((prev) => ({ ...prev, [tx.id]: e.target.value }))}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    onClick={() => handleReconcile(tx.id)}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-500"
                  >
                    Match &amp; Calculate Commission
                  </button>
                </div>
              )}

              {tx.commission && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-800 text-xs">
                  <div>
                    Commission: <strong className="text-white">${Number(tx.commission.amount).toFixed(2)}</strong> ·
                    Status: <strong className="text-amber-300">{tx.commission.status}</strong>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleReviewCommission(tx.commission!.id, "CONFIRMED")}
                      className="px-3 py-1 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-500"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => handleReviewCommission(tx.commission!.id, "DISPUTED")}
                      className="px-3 py-1 rounded border border-amber-500/40 text-amber-300 font-semibold hover:bg-amber-500/10"
                    >
                      Dispute
                    </button>
                    <button
                      onClick={() => handleReviewCommission(tx.commission!.id, "REVERSED")}
                      className="px-3 py-1 rounded border border-red-500/40 text-red-300 font-semibold hover:bg-red-500/10"
                    >
                      Reverse
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
