"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { BRAND_NAV_ITEMS } from "@/lib/brand";

interface BrandReportResponse {
  summary: {
    totalOrders: number;
    matchedOrders: number;
    totalRevenue: number;
    estimatedCommissions: number;
    confirmedCommissions: number;
  };
  byProduct: Array<{ title: string; orders: number; revenue: number; commissions: number }>;
}

export default function BrandReportsPage() {
  const { user, apiRequest } = useAuth();
  const [report, setReport] = useState<BrandReportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiRequest<BrandReportResponse>("/api/brand/reports")
      .then((res) => {
        setReport(res);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load brand report"));
  }, [user, apiRequest]);

  const handleExportCsv = () => {
    if (!report) return;
    const rows = [
      ["Product", "Orders", "Revenue (USD)", "Commissions (USD)"],
      ...report.byProduct.map((p) => [
        p.title,
        String(p.orders),
        p.revenue.toFixed(2),
        p.commissions.toFixed(2),
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replaceAll('"', '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `brand-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      role="BRAND"
      title="Sales & Commission Reports"
      subtitle="Inspect attributed revenue and creator commissions across your product catalog."
      navItems={BRAND_NAV_ITEMS}
    >
      <div className="flex justify-end mb-4">
        <button
          onClick={handleExportCsv}
          disabled={!report || report.byProduct.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50 transition"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Total Orders</p>
          <p className="text-2xl font-bold text-white mt-1">
            {report?.summary.matchedOrders ?? 0}{" "}
            <span className="text-xs font-normal text-slate-400">/ {report?.summary.totalOrders ?? 0}</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Attributed Revenue</p>
          <p className="text-2xl font-bold text-emerald-400 mt-1">
            ${(report?.summary.totalRevenue ?? 0).toFixed(2)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Estimated Commissions</p>
          <p className="text-2xl font-bold text-amber-300 mt-1">
            ${(report?.summary.estimatedCommissions ?? 0).toFixed(2)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Confirmed Commissions</p>
          <p className="text-2xl font-bold text-white mt-1">
            ${(report?.summary.confirmedCommissions ?? 0).toFixed(2)}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <h2 className="text-base font-semibold text-white mb-4">Performance by Product</h2>
        {!report || report.byProduct.length === 0 ? (
          <p className="text-sm text-slate-400">No attributed product sales yet.</p>
        ) : (
          <div className="space-y-2.5">
            {report.byProduct.map((p) => (
              <div key={p.title} className="flex items-center justify-between text-sm border-b border-slate-800 pb-2">
                <div>
                  <p className="font-medium text-white">{p.title}</p>
                  <p className="text-xs text-slate-400">{p.orders} orders</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-emerald-300">${p.revenue.toFixed(2)} rev</p>
                  <p className="text-xs text-slate-400">${p.commissions.toFixed(2)} comm</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
