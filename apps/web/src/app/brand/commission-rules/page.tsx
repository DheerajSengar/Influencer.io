"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { BRAND_NAV_ITEMS, BrandProduct, CommissionRule, statusBadgeClass } from "@/lib/brand";

export default function BrandCommissionRulesPage() {
  const { user, apiRequest } = useAuth();
  const [products, setProducts] = useState<BrandProduct[]>([]);
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [productId, setProductId] = useState("");
  const [type, setType] = useState<"PERCENTAGE" | "FIXED">("PERCENTAGE");
  const [rate, setRate] = useState("10");
  const [cookieWindowDays, setCookieWindowDays] = useState("30");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [prodRes, ruleRes] = await Promise.all([
        apiRequest<{ products: BrandProduct[] }>("/api/brand/products"),
        apiRequest<{ rules: CommissionRule[] }>("/api/brand/commission-rules"),
      ]);
      setProducts(prodRes.products);
      setRules(ruleRes.rules);
      if (prodRes.products.length > 0 && !productId) {
        setProductId(prodRes.products[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load commission rules");
    }
  }, [user, apiRequest, productId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await apiRequest("/api/brand/commission-rules", {
        method: "POST",
        body: JSON.stringify({
          productId,
          type,
          rate: Number(rate),
          cookieWindowDays: Number(cookieWindowDays),
        }),
      });
      setMessage("Commission rule submitted for admin approval.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create commission rule");
    }
  };

  const handleDelete = async (ruleId: string) => {
    setError(null);
    try {
      await apiRequest(`/api/brand/commission-rules/${ruleId}`, { method: "DELETE" });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete rule");
    }
  };

  return (
    <AppShell
      role="BRAND"
      title="Commission Rules"
      subtitle="Define percentage or fixed affiliate commissions per product for admin review."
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
          <h2 className="text-base font-semibold text-white mb-4">Create Commission Rule</h2>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Product</label>
              <select
                required
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                {products.length === 0 ? (
                  <option value="">No products available</option>
                ) : (
                  products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Commission Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as "PERCENTAGE" | "FIXED")}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="PERCENTAGE">Percentage (%)</option>
                <option value="FIXED">Fixed Amount ($)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                {type === "PERCENTAGE" ? "Rate (%)" : "Amount ($)"}
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Cookie Attribution Window (Days)</label>
              <input
                type="number"
                min={1}
                max={365}
                required
                value={cookieWindowDays}
                onChange={(e) => setCookieWindowDays(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={products.length === 0}
              className="w-full py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 disabled:opacity-50 transition"
            >
              Submit Rule
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <h2 className="text-base font-semibold text-white mb-4">Configured Rules ({rules.length})</h2>
          {rules.length === 0 ? (
            <p className="text-sm text-slate-400">No commission rules created yet.</p>
          ) : (
            <div className="space-y-3">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="text-sm font-semibold text-white">{rule.product?.title ?? rule.productId}</h3>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusBadgeClass(rule.approvalStatus)}`}>
                        {rule.approvalStatus}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      {rule.type === "PERCENTAGE" ? `${rule.rate}%` : `$${Number(rule.rate).toFixed(2)}`} ·{" "}
                      {rule.cookieWindowDays}-day window
                    </p>
                  </div>
                  <button
                    onClick={() => handleDelete(rule.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition"
                    title="Delete rule"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
