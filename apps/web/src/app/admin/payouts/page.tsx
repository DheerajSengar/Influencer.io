"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { ADMIN_NAV_ITEMS } from "@/lib/admin";

interface AdminPayoutItem {
  id: string;
  amount: string;
  currency: string;
  status: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
  paymentMethod: string;
  referenceId: string | null;
  createdAt: string;
  creator: { id: string; name: string; email: string };
}

export default function AdminPayoutsPage() {
  const { user, apiRequest } = useAuth();
  const [payouts, setPayouts] = useState<AdminPayoutItem[]>([]);
  const [references, setReferences] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const loadPayouts = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ payouts: AdminPayoutItem[] }>("/api/admin/payouts");
      setPayouts(res.payouts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load payouts");
    }
  }, [user, apiRequest]);

  useEffect(() => {
    loadPayouts();
  }, [loadPayouts]);

  const handleProcess = async (
    payoutId: string,
    status: "PROCESSING" | "COMPLETED" | "FAILED"
  ) => {
    setError(null);
    try {
      await apiRequest(`/api/admin/payouts/${payoutId}/process`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          referenceId: references[payoutId] ?? "",
        }),
      });
      await loadPayouts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process payout");
    }
  };

  return (
    <AppShell
      role="ADMIN"
      title="Payout Processing"
      subtitle="Process creator withdrawal requests, record payment gateway references, and notify creators."
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {payouts.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-400">
          No payout requests submitted yet.
        </div>
      ) : (
        <div className="space-y-4">
          {payouts.map((p) => (
            <div key={p.id} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">
                    {p.creator.name} ({p.creator.email}) · {p.currency} {Number(p.amount).toFixed(2)}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Method: {p.paymentMethod} {p.referenceId ? `· Ref: ${p.referenceId}` : ""}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full border border-slate-700 text-[10px] font-semibold text-slate-200 self-start">
                  {p.status}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                <input
                  type="text"
                  placeholder="Gateway / Bank Reference ID"
                  value={references[p.id] ?? p.referenceId ?? ""}
                  onChange={(e) => setReferences((prev) => ({ ...prev, [p.id]: e.target.value }))}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                />
                <button
                  onClick={() => handleProcess(p.id, "PROCESSING")}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                >
                  Mark Processing
                </button>
                <button
                  onClick={() => handleProcess(p.id, "COMPLETED")}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
                >
                  Complete Payout
                </button>
                <button
                  onClick={() => handleProcess(p.id, "FAILED")}
                  className="px-3 py-1.5 rounded-lg border border-red-500/40 text-red-300 text-xs font-semibold hover:bg-red-500/10"
                >
                  Mark Failed
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
