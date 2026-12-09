"use client";

import { AppShell } from "@/components/AppShell";

const NAV_ITEMS = [
  { label: "Overview", href: "/brand" },
  { label: "Brand Verification", href: "/brand", badge: "Phase 2" },
  { label: "Products", href: "/brand", badge: "Phase 2" },
  { label: "Commission Rules", href: "/brand", badge: "Phase 2" },
  { label: "Sales Data Upload", href: "/brand", badge: "Phase 6" },
  { label: "Reports", href: "/brand", badge: "Phase 8" },
];

export default function BrandDashboardPage() {
  return (
    <AppShell
      role="BRAND"
      title="Brand Dashboard"
      subtitle="Manage your product catalog, set commission rules, and upload sales conversion data."
      navItems={NAV_ITEMS}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Verification Status</p>
          <p className="text-2xl font-bold text-amber-400 mt-1">Pending</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Approved Products</p>
          <p className="text-2xl font-bold text-white mt-1">0</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <p className="text-xs text-slate-400">Attributed Sales</p>
          <p className="text-2xl font-bold text-white mt-1">$0.00</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
        <h2 className="text-base font-semibold text-white">Phase 1 Foundation Ready</h2>
        <p className="text-sm text-slate-400 mt-1">
          Brand Web App workspace is ready. Phase 2 will add brand onboarding, product CRUD, and commission rule submission.
        </p>
      </div>
    </AppShell>
  );
}
