"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { BRAND_NAV_ITEMS, BrandProfile, BrandStats, statusBadgeClass } from "@/lib/brand";

export default function BrandDashboardPage() {
  const { user, apiRequest } = useAuth();
  const [brand, setBrand] = useState<BrandProfile | null>(null);
  const [stats, setStats] = useState<BrandStats>({ totalProducts: 0, approvedProducts: 0, pendingRules: 0 });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ brand: BrandProfile; stats: BrandStats }>("/api/brand/profile")
      .then((res) => {
        setBrand(res.brand);
        setStats(res.stats);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Could not load brand profile");
      });
  }, [user, apiRequest]);

  const verificationStatus = brand?.verificationStatus ?? "PENDING";

  return (
    <AppShell
      role="BRAND"
      title={brand ? `${brand.companyName} — Brand Dashboard` : "Brand Dashboard"}
      subtitle="Manage your brand verification, product catalog, and commission rules."
      navItems={BRAND_NAV_ITEMS}
    >
      {error && (
        <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          API sync notice: {error}. Ensure the Express API and PostgreSQL database are running.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Verification Status</p>
          <div className="mt-2">
            <span className={`inline-flex px-2.5 py-1 rounded-full border text-xs font-semibold ${statusBadgeClass(verificationStatus)}`}>
              {verificationStatus}
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Products (Approved / Total)</p>
          <p className="text-2xl font-bold text-white mt-1">
            {stats.approvedProducts} <span className="text-sm font-normal text-slate-400">/ {stats.totalProducts}</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Pending Commission Rules</p>
          <p className="text-2xl font-bold text-white mt-1">{stats.pendingRules}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/brand/verification"
          className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 hover:border-emerald-500/40 transition"
        >
          <h2 className="text-base font-semibold text-white">1. Brand Verification</h2>
          <p className="text-sm text-slate-400 mt-1">Complete company profile, website, and logo for admin approval.</p>
        </Link>
        <Link
          href="/brand/products"
          className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 hover:border-emerald-500/40 transition"
        >
          <h2 className="text-base font-semibold text-white">2. Add &amp; Import Products</h2>
          <p className="text-sm text-slate-400 mt-1">Create individual products or bulk-import your catalog via JSON.</p>
        </Link>
        <Link
          href="/brand/commission-rules"
          className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 hover:border-emerald-500/40 transition"
        >
          <h2 className="text-base font-semibold text-white">3. Set Commission Rules</h2>
          <p className="text-sm text-slate-400 mt-1">Configure percentage or fixed payouts and cookie attribution windows.</p>
        </Link>
      </div>
    </AppShell>
  );
}
