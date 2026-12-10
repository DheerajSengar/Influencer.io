"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { CREATOR_NAV_ITEMS, CreatorProfile, CreatorStats } from "@/lib/creator";

export default function CreatorDashboardPage() {
  const { user, apiRequest } = useAuth();
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [stats, setStats] = useState<CreatorStats>({ activeLinks: 0, totalClicks: 0, confirmedEarnings: 0 });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ profile: CreatorProfile; stats: CreatorStats }>("/api/creator/profile")
      .then((res) => {
        setProfile(res.profile);
        setStats(res.stats);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load creator profile"));
  }, [user, apiRequest]);

  return (
    <AppShell
      role="CREATOR"
      title={profile ? `Welcome, ${profile.name}` : "Creator Dashboard"}
      subtitle="Discover approved brand products, generate affiliate links, and manage your social connections."
      navItems={CREATOR_NAV_ITEMS}
    >
      {error && (
        <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          API sync notice: {error}. Ensure the Express API and PostgreSQL database are running.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Active Affiliate Links</p>
          <p className="text-2xl font-bold text-white mt-1">{stats.activeLinks}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Tracked Clicks</p>
          <p className="text-2xl font-bold text-white mt-1">{stats.totalClicks}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Confirmed Commissions</p>
          <p className="text-2xl font-bold text-white mt-1">${stats.confirmedEarnings.toFixed(2)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/creator/profile"
          className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 hover:border-indigo-500/40 transition"
        >
          <h2 className="text-base font-semibold text-white">1. Social Profile</h2>
          <p className="text-sm text-slate-400 mt-1">
            {profile?.instagramHandle
              ? `Connected Instagram: @${profile.instagramHandle.replace(/^@/, "")}`
              : "Connect your Instagram handle and YouTube channel ID."}
          </p>
        </Link>
        <Link
          href="/creator/catalog"
          className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 hover:border-indigo-500/40 transition"
        >
          <h2 className="text-base font-semibold text-white">2. Browse Product Catalog</h2>
          <p className="text-sm text-slate-400 mt-1">Explore approved brand products and commission rates.</p>
        </Link>
        <Link
          href="/creator/links"
          className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 hover:border-indigo-500/40 transition"
        >
          <h2 className="text-base font-semibold text-white">3. Manage Affiliate Links</h2>
          <p className="text-sm text-slate-400 mt-1">Copy shareable tracking links, inspect UTM tags, and toggle status.</p>
        </Link>
      </div>
    </AppShell>
  );
}
