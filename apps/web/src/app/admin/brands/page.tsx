"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { ADMIN_NAV_ITEMS } from "@/lib/admin";
import { ApprovalStatus, statusBadgeClass } from "@/lib/brand";

interface AdminBrandItem {
  id: string;
  companyName: string;
  website: string | null;
  verificationStatus: ApprovalStatus;
  user: { name: string; email: string };
  _count: { products: number; commissionRules: number };
}

export default function AdminBrandsPage() {
  const { user, apiRequest } = useAuth();
  const [brands, setBrands] = useState<AdminBrandItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadBrands = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ brands: AdminBrandItem[] }>("/api/admin/brands");
      setBrands(res.brands);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load brands");
    }
  }, [user, apiRequest]);

  useEffect(() => {
    loadBrands();
  }, [loadBrands]);

  const handleDecision = async (brandId: string, status: "APPROVED" | "REJECTED") => {
    setError(null);
    try {
      await apiRequest(`/api/admin/brands/${brandId}/verification`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadBrands();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update brand status");
    }
  };

  return (
    <AppShell
      role="ADMIN"
      title="Brand Approvals"
      subtitle="Verify brand onboarding applications before they can publish products."
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {brands.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-400">
          No brands registered yet.
        </div>
      ) : (
        <div className="space-y-3">
          {brands.map((brand) => (
            <div
              key={brand.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-base font-semibold text-white">{brand.companyName}</h3>
                  <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusBadgeClass(brand.verificationStatus)}`}>
                    {brand.verificationStatus}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Owner: {brand.user.name} ({brand.user.email}) · Products: {brand._count.products}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleDecision(brand.id, "APPROVED")}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
                >
                  Approve
                </button>
                <button
                  onClick={() => handleDecision(brand.id, "REJECTED")}
                  className="px-3 py-1.5 rounded-lg border border-red-500/40 text-red-300 text-xs font-semibold hover:bg-red-500/10"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
