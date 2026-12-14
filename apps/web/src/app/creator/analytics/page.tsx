"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ClickChart, DailyClickPoint } from "@/components/ClickChart";
import { useAuth } from "@/context/AuthContext";
import { CREATOR_NAV_ITEMS } from "@/lib/creator";

interface CreatorAnalyticsResponse {
  days: number;
  totalClicks: number;
  dailyClicks: DailyClickPoint[];
  byLink: Array<{ shortCode: string; productTitle: string; utmSource: string | null; clicks: number }>;
  byPlatform?: Array<{ platform: string; clicks: number }>;
  byVideo?: Array<{ videoId: string; clicks: number }>;
  topReferers: Array<{ referer: string; count: number }>;
}

export default function CreatorAnalyticsPage() {
  const { user, apiRequest } = useAuth();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<CreatorAnalyticsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiRequest<CreatorAnalyticsResponse>(`/api/creator/analytics?days=${days}`)
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load analytics"));
  }, [user, days, apiRequest]);

  return (
    <AppShell
      role="CREATOR"
      title="Click & Traffic Analytics"
      subtitle="Monitor link clicks, daily trends, and top traffic referrers."
      navItems={CREATOR_NAV_ITEMS}
    >
      <div className="flex items-center justify-between mb-6">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-5 py-3">
          <p className="text-xs text-slate-400">Total Clicks ({days}d)</p>
          <p className="text-2xl font-bold text-white">{data?.totalClicks ?? 0}</p>
        </div>
        <div className="flex gap-2">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                days === d
                  ? "bg-indigo-600 border-indigo-500 text-white"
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

        {data?.byPlatform && data.byPlatform.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.byPlatform.map((p) => (
              <div key={p.platform} className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <p className="text-xs text-slate-400">{p.platform} Clicks</p>
                <p className="text-xl font-bold text-white mt-1">{p.clicks}</p>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="text-base font-semibold text-white mb-4">Clicks by Affiliate Link</h2>
            {!data || data.byLink.length === 0 ? (
              <p className="text-sm text-slate-400">No link clicks recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.byLink.map((item) => (
                  <div key={item.shortCode} className="flex items-center justify-between text-sm border-b border-slate-800 pb-2">
                    <div>
                      <p className="font-medium text-white">{item.productTitle}</p>
                      <p className="text-xs font-mono text-slate-400">/r/{item.shortCode}</p>
                    </div>
                    <span className="font-bold text-indigo-300">{item.clicks}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="text-base font-semibold text-white mb-4">Top Referrers</h2>
            {!data || data.topReferers.length === 0 ? (
              <p className="text-sm text-slate-400">No referrer data yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.topReferers.map((ref) => (
                  <div key={ref.referer} className="flex items-center justify-between text-sm border-b border-slate-800 pb-2">
                    <span className="text-slate-300 truncate max-w-[80%]">{ref.referer}</span>
                    <span className="font-bold text-white">{ref.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
