"use client";

import { AppShell } from "@/components/AppShell";

const NAV_ITEMS = [
  { label: "Overview", href: "/admin" },
  { label: "Brand Approvals", href: "/admin", badge: "Phase 6" },
  { label: "Product & Rule Reviews", href: "/admin", badge: "Phase 6" },
  { label: "Creators", href: "/admin", badge: "Phase 6" },
  { label: "Transactions", href: "/admin", badge: "Phase 6" },
  { label: "Commissions & Payouts", href: "/admin", badge: "Phase 7" },
];

export default function AdminDashboardPage() {
  return (
    <AppShell
      role="ADMIN"
      title="Admin Panel"
      subtitle="Approve brands and products, reconcile transactions, confirm commissions, and process creator payouts."
      navItems={NAV_ITEMS}
    >
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Pending Brands</p>
          <p className="text-2xl font-bold text-white mt-1">0</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Pending Rules</p>
          <p className="text-2xl font-bold text-white mt-1">0</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Unconfirmed Commissions</p>
          <p className="text-2xl font-bold text-white mt-1">0</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Pending Payouts</p>
          <p className="text-2xl font-bold text-white mt-1">$0.00</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
        <h2 className="text-base font-semibold text-white">Phase 1 Foundation Ready</h2>
        <p className="text-sm text-slate-400 mt-1">
          Admin Panel workspace is ready. Phase 6 and Phase 7 will enable brand/product approvals, transaction matching,
          commission confirmation, and payout processing.
        </p>
      </div>
    </AppShell>
  );
}
