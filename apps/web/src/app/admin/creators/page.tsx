"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { ADMIN_NAV_ITEMS } from "@/lib/admin";

interface AdminCreatorItem {
  id: string;
  name: string;
  email: string;
  status: "ACTIVE" | "PENDING" | "SUSPENDED";
  instagramHandle: string | null;
  _count: { affiliateLinks: number; commissions: number };
}

export default function AdminCreatorsPage() {
  const { user, apiRequest } = useAuth();
  const [creators, setCreators] = useState<AdminCreatorItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadCreators = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ creators: AdminCreatorItem[] }>("/api/admin/creators");
      setCreators(res.creators);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load creators");
    }
  }, [user, apiRequest]);

  useEffect(() => {
    loadCreators();
  }, [loadCreators]);

  const toggleStatus = async (creator: AdminCreatorItem) => {
    const nextStatus = creator.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    await apiRequest(`/api/admin/creators/${creator.id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: nextStatus }),
    });
    await loadCreators();
  };

  return (
    <AppShell
      role="ADMIN"
      title="Creator Management"
      subtitle="View registered creators, social handles, link activity, and account status."
      navItems={ADMIN_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {creators.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-400">
          No creators registered yet.
        </div>
      ) : (
        <div className="space-y-3">
          {creators.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex items-center justify-between"
            >
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {c.name} <span className="text-xs font-normal text-slate-400">({c.email})</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  IG: {c.instagramHandle ?? "Not linked"} · Links: {c._count.affiliateLinks} · Commissions:{" "}
                  {c._count.commissions}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-300">{c.status}</span>
                <button
                  onClick={() => toggleStatus(c)}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                >
                  {c.status === "ACTIVE" ? "Suspend" : "Activate"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
