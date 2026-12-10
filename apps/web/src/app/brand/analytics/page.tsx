"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ClickChart, DailyClickPoint } from "@/components/ClickChart";
import { useAuth } from "@/context/AuthContext";
import { BRAND_NAV_ITEMS } from "@/lib/brand";

interface BrandAnalyticsResponse {
  days: number;
  totalClicks: number;
  dailyClicks: DailyClickPoint[];
  byProduct: Array<{ productId: string; title: string; clicks: number }>;
}

export default function BrandAnalyticsPage() {
  const { user, apiRequest } = useAuth();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<BrandAnalyticsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiRequest<BrandAnalyticsResponse>(`/api/brand/analytics?days=${days}`)
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load brand analytics"));
  }, [user, days, apiRequest]);

  return (
    <AppShell
      role="BRAND"
      title="Brand Traffic Analytics"
      subtitle="Track affiliate clicks across your product catalog."
      navItems={BRAND_NAV_ITEMS}
    >
      <div className="flex items-center justify-between mb-6">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-5 py-3">
          <p className="text-xs text-slate-400">Total Product Clicks ({days}d)</p>
          <p className="text-2xl font-bold text-white">{data?.totalClicks ?? 0}</p>
        </div>
        <div className="flex gap-2">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                days === d
                  ? "bg-emerald-600 border-emerald-500 text-white"
                  : "bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800"
              }`}
            >
              {d}D
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="space-y-6">
        <ClickChart data={data?.dailyClicks ?? []} />

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <h2 className="text-base font-semibold text-white mb-4">Clicks by Product</h2>
          {!data || data.byProduct.length === 0 ? (
            <p className="text-sm text-slate-400">No product clicks recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {data.byProduct.map((item) => (
                <div key={item.productId} className="flex items-center justify-between text-sm border-b border-slate-800 pb-2">
                  <span className="font-medium text-white">{item.title}</span>
                  <span className="font-bold text-emerald-300">{item.clicks}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
