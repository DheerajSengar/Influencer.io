"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { ADMIN_NAV_ITEMS } from "@/lib/admin";
import { ApprovalStatus, statusBadgeClass } from "@/lib/brand";

interface AdminProductItem {
  id: string;
  title: string;
  price: string;
  currency: string;
  approvalStatus: ApprovalStatus;
  brand: { companyName: string };
  commissionRules: Array<{
    id: string;
    type: "PERCENTAGE" | "FIXED";
    rate: string;
    approvalStatus: ApprovalStatus;
  }>;
}

export default function AdminCatalogPage() {
  const { user, apiRequest } = useAuth();
  const [products, setProducts] = useState<AdminProductItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadProducts = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ products: AdminProductItem[] }>("/api/admin/products");
      setProducts(res.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load products");
    }
  }, [user, apiRequest]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const reviewProduct = async (productId: string, status: "APPROVED" | "REJECTED") => {
    await apiRequest(`/api/admin/products/${productId}/approval`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await loadProducts();
  };

  const reviewRule = async (ruleId: string, status: "APPROVED" | "REJECTED") => {
    await apiRequest(`/api/admin/commission-rules/${ruleId}/approval`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await loadProducts();
  };

  return (
    <AppShell
      role="ADMIN"
      title="Product & Commission Rule Reviews"
      subtitle="Approve brand products and commission rules before they appear in the Creator catalog."
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {products.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-400">
          No products submitted yet.
        </div>
      ) : (
        <div className="space-y-4">
          {products.map((product) => (
            <div key={product.id} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-base font-semibold text-white">{product.title}</h3>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusBadgeClass(product.approvalStatus)}`}>
                      {product.approvalStatus}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {product.brand.companyName} · {product.currency} {Number(product.price).toFixed(2)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => reviewProduct(product.id, "APPROVED")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
                  >
                    Approve Product
                  </button>
                  <button
                    onClick={() => reviewProduct(product.id, "REJECTED")}
                    className="px-3 py-1.5 rounded-lg border border-red-500/40 text-red-300 text-xs font-semibold hover:bg-red-500/10"
                  >
                    Reject
                  </button>
                </div>
              </div>

              {product.commissionRules.length > 0 && (
                <div className="border-t border-slate-800 pt-3 space-y-2">
                  {product.commissionRules.map((rule) => (
                    <div key={rule.id} className="flex items-center justify-between text-xs bg-slate-950/60 rounded-lg p-3">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-200">
                          Rule: {rule.type === "PERCENTAGE" ? `${rule.rate}%` : `$${Number(rule.rate).toFixed(2)}`}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusBadgeClass(rule.approvalStatus)}`}>
                          {rule.approvalStatus}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => reviewRule(rule.id, "APPROVED")}
                          className="text-emerald-400 hover:underline font-semibold"
                        >
                          Approve Rule
                        </button>
                        <button
                          onClick={() => reviewRule(rule.id, "REJECTED")}
                          className="text-red-400 hover:underline font-semibold"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
