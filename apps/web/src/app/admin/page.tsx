"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { ADMIN_NAV_ITEMS, AdminOverview } from "@/lib/admin";

export default function AdminDashboardPage() {
  const { user, apiRequest } = useAuth();
  const [overview, setOverview] = useState<AdminOverview>({
    pendingBrands: 0,
    pendingProducts: 0,
    pendingRules: 0,
    pendingTransactions: 0,
    estimatedCommissions: 0,
    pendingPayoutAmount: 0,
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiRequest<AdminOverview>("/api/admin/overview")
      .then((res) => {
        setOverview(res);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load admin overview"));
  }, [user, apiRequest]);

  return (
    <AppShell
      role="ADMIN"
      title="Admin Panel"
      subtitle="Approve brands and products, manage creators, reconcile transactions, and confirm commissions."
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          API sync notice: {error}. Ensure the Express API and PostgreSQL database are running.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Pending Brands</p>
          <p className="text-2xl font-bold text-white mt-1">{overview.pendingBrands}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Pending Products / Rules</p>
          <p className="text-2xl font-bold text-white mt-1">
            {overview.pendingProducts} / {overview.pendingRules}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Unconfirmed Commissions</p>
          <p className="text-2xl font-bold text-white mt-1">{overview.estimatedCommissions}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Pending Payouts</p>
          <p className="text-2xl font-bold text-white mt-1">${overview.pendingPayoutAmount.toFixed(2)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link href="/admin/brands" className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 hover:border-amber-500/40 transition">
          <h2 className="text-base font-semibold text-white">Brand Approvals</h2>
          <p className="text-xs text-slate-400 mt-1">Verify or reject brand onboarding requests.</p>
        </Link>
        <Link href="/admin/catalog" className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 hover:border-amber-500/40 transition">
          <h2 className="text-base font-semibold text-white">Product &amp; Rule Reviews</h2>
          <p className="text-xs text-slate-400 mt-1">Approve products and commission rules for creators.</p>
        </Link>
        <Link href="/admin/creators" className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 hover:border-amber-500/40 transition">
          <h2 className="text-base font-semibold text-white">Creator Management</h2>
          <p className="text-xs text-slate-400 mt-1">Monitor creators and manage account status.</p>
        </Link>
        <Link href="/admin/transactions" className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 hover:border-amber-500/40 transition">
          <h2 className="text-base font-semibold text-white">Transactions &amp; Commissions</h2>
          <p className="text-xs text-slate-400 mt-1">Reconcile sales and confirm creator commissions.</p>
        </Link>
      </div>
    </AppShell>
  );
}
