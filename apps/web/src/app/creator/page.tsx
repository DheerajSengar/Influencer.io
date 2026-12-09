"use client";

import { AppShell } from "@/components/AppShell";

const NAV_ITEMS = [
  { label: "Overview", href: "/creator" },
  { label: "Product Catalog", href: "/creator", badge: "Phase 3" },
  { label: "Affiliate Links", href: "/creator", badge: "Phase 3" },
  { label: "Auto DM & Replies", href: "/creator", badge: "Phase 5" },
  { label: "Analytics", href: "/creator", badge: "Phase 4" },
  { label: "Earnings & Payouts", href: "/creator", badge: "Phase 7" },
];

export default function CreatorDashboardPage() {
  return (
    <AppShell
      role="CREATOR"
      title="Creator Dashboard"
      subtitle="Discover approved brand products, generate affiliate links, and automate Instagram DM delivery."
      navItems={NAV_ITEMS}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Active Affiliate Links</p>
          <p className="text-2xl font-bold text-white mt-1">0</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Tracked Clicks</p>
          <p className="text-2xl font-bold text-white mt-1">0</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Confirmed Commissions</p>
          <p className="text-2xl font-bold text-white mt-1">$0.00</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
        <h2 className="text-base font-semibold text-white">Phase 1 Foundation Ready</h2>
        <p className="text-sm text-slate-400 mt-1">
          Role-based Creator workspace is wired. Next phases will connect Instagram/Google OAuth profile sync,
          approved product discovery, short-link generation, and Meta Graph API Auto DM workflows.
        </p>
      </div>
    </AppShell>
  );
}
