"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, ShieldCheck, Sparkles, Store } from "lucide-react";
import { useAuth, UserRole } from "@/context/AuthContext";

interface NavItem {
  label: string;
  href: string;
  badge?: string;
}

interface AppShellProps {
  role: UserRole;
  title: string;
  subtitle: string;
  navItems: NavItem[];
  children: React.ReactNode;
}

const ROLE_META: Record<UserRole, { label: string; color: string; icon: React.ReactNode }> = {
  CREATOR: {
    label: "Creator App",
    color: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    icon: <Sparkles className="h-4 w-4 text-indigo-400" />,
  },
  BRAND: {
    label: "Brand Web App",
    color: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    icon: <Store className="h-4 w-4 text-emerald-400" />,
  },
  ADMIN: {
    label: "Admin Panel",
    color: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    icon: <ShieldCheck className="h-4 w-4 text-amber-400" />,
  },
};

export function AppShell({ role, title, subtitle, navItems, children }: AppShellProps) {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const meta = ROLE_META[role];

  const handleSignOut = async () => {
    await signOut();
    router.push("/");
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      <aside className="w-64 border-r border-slate-800 bg-slate-900/60 flex flex-col justify-between p-5">
        <div>
          <Link href="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white mb-6">
            <span className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center text-sm font-extrabold">
              I
            </span>
            Influencer.io
          </Link>

          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium mb-6 ${meta.color}`}>
            {meta.icon}
            {meta.label}
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="flex items-center justify-between px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition"
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                    {item.badge}
                  </span>
                )}
              </Link>
            ))}
          </nav>
        </div>

        <div className="border-t border-slate-800 pt-4 space-y-3">
          <div className="text-xs text-slate-400">
            <p className="font-medium text-slate-200 truncate">{user?.name ?? "Guest Session"}</p>
            <p className="truncate">{user?.email ?? "Not signed in"}</p>
          </div>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            Switch Role / Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-8 overflow-y-auto">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-white">{title}</h1>
          <p className="text-sm text-slate-400 mt-1">{subtitle}</p>
        </header>
        {children}
      </main>
    </div>
  );
}
