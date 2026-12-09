"use client";

import Link from "next/link";
import { ArrowRight, ShieldCheck, Sparkles, Store } from "lucide-react";

const PORTALS = [
  {
    role: "CREATOR",
    title: "Creator App",
    description: "Discover approved products, generate tracked affiliate links, configure Instagram Auto DM, and monitor commissions.",
    href: "/login?role=CREATOR",
    accent: "border-indigo-500/30 hover:border-indigo-400",
    icon: <Sparkles className="h-6 w-6 text-indigo-400" />,
  },
  {
    role: "BRAND",
    title: "Brand Web App",
    description: "Onboard your brand, manage product catalogs, define commission rules, upload sales data, and view attribution reports.",
    href: "/login?role=BRAND",
    accent: "border-emerald-500/30 hover:border-emerald-400",
    icon: <Store className="h-6 w-6 text-emerald-400" />,
  },
  {
    role: "ADMIN",
    title: "Admin Panel",
    description: "Verify brands and creators, approve products & commission rules, reconcile transactions, and process payouts.",
    href: "/login?role=ADMIN",
    accent: "border-amber-500/30 hover:border-amber-400",
    icon: <ShieldCheck className="h-6 w-6 text-amber-400" />,
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center px-6 py-16">
      <div className="max-w-4xl w-full text-center mb-12">
        <span className="inline-block px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-xs font-medium mb-4">
          Phase 1 — Foundation &amp; Role-Based Access
        </span>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white">
          Influencer.io Affiliate Platform
        </h1>
        <p className="text-slate-400 mt-4 max-w-2xl mx-auto">
          Select your portal to sign in and access your workspace.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl w-full">
        {PORTALS.map((portal) => (
          <Link
            key={portal.role}
            href={portal.href}
            className={`group rounded-2xl border bg-slate-900/70 p-6 transition flex flex-col justify-between ${portal.accent}`}
          >
            <div>
              <div className="h-12 w-12 rounded-xl bg-slate-800/80 flex items-center justify-center mb-5">
                {portal.icon}
              </div>
              <h2 className="text-xl font-semibold text-white mb-2">{portal.title}</h2>
              <p className="text-sm text-slate-400 leading-relaxed">{portal.description}</p>
            </div>
            <div className="mt-6 flex items-center gap-2 text-sm font-medium text-slate-200 group-hover:translate-x-1 transition-transform">
              Enter {portal.title}
              <ArrowRight className="h-4 w-4" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
