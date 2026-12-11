"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { BRAND_NAV_ITEMS } from "@/lib/brand";

interface BrandTransactionItem {
  id: string;
  externalOrderId: string;
  orderAmount: string;
  currency: string;
  status: string;
  purchasedAt: string;
  affiliateLink: {
    shortCode: string;
    creator: { name: string; email: string };
    product: { title: string };
  } | null;
  commission: { id: string; amount: string; status: string } | null;
}

export default function BrandSalesPage() {
  const { user, apiRequest } = useAuth();
  const [transactions, setTransactions] = useState<BrandTransactionItem[]>([]);
  const [externalOrderId, setExternalOrderId] = useState("");
  const [orderAmount, setOrderAmount] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSales = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ transactions: BrandTransactionItem[] }>("/api/brand/sales");
      setTransactions(res.transactions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sales data");
    }
  }, [user, apiRequest]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await apiRequest("/api/brand/sales/upload", {
        method: "POST",
        body: JSON.stringify({
          sales: [
            {
              externalOrderId,
              orderAmount: Number(orderAmount),
              currency: "USD",
              shortCode: shortCode.trim() || undefined,
            },
          ],
        }),
      });
      setExternalOrderId("");
      setOrderAmount("");
      setShortCode("");
      setMessage("Sale uploaded and queued for attribution/admin review.");
      await loadSales();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload sale");
    }
  };

  return (
    <AppShell
      role="BRAND"
      title="Sales Data Upload"
      subtitle="Upload order conversions with affiliate short codes or click IDs to calculate creator commissions."
      navItems={BRAND_NAV_ITEMS}
    >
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <h2 className="text-base font-semibold text-white mb-4">Record Sale Conversion</h2>
          <form onSubmit={handleUpload} className="space-y-3">
            <input
              type="text"
              required
              placeholder="External Order ID (e.g. ORD-1001) *"
              value={externalOrderId}
              onChange={(e) => setExternalOrderId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <input
              type="number"
              step="0.01"
              required
              placeholder="Order Amount (USD) *"
              value={orderAmount}
              onChange={(e) => setOrderAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              placeholder="Affiliate Short Code (optional)"
              value={shortCode}
              onChange={(e) => setShortCode(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 transition"
            >
              Upload Sale
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <h2 className="text-base font-semibold text-white mb-4">Uploaded Transactions ({transactions.length})</h2>
          {transactions.length === 0 ? (
            <p className="text-sm text-slate-400">No sales uploaded yet.</p>
          ) : (
            <div className="space-y-3">
              {transactions.map((tx) => (
                <div key={tx.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {tx.externalOrderId} · {tx.currency} {Number(tx.orderAmount).toFixed(2)}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      {tx.affiliateLink
                        ? `Matched: ${tx.affiliateLink.product.title} (/r/${tx.affiliateLink.shortCode})`
                        : "Unmatched — awaiting Admin reconciliation"}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="px-2.5 py-0.5 rounded-full border border-slate-700 text-[10px] font-semibold text-slate-200">
                      {tx.status}
                    </span>
                    {tx.commission && (
                      <p className="text-xs text-emerald-400 mt-1">
                        Comm: ${Number(tx.commission.amount).toFixed(2)} ({tx.commission.status})
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
