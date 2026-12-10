"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { AffiliateLinkItem, CREATOR_NAV_ITEMS, getShareableTrackingUrl } from "@/lib/creator";

export default function CreatorLinksPage() {
  const { user, apiRequest } = useAuth();
  const [links, setLinks] = useState<AffiliateLinkItem[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLinks = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ links: AffiliateLinkItem[] }>("/api/creator/links");
      setLinks(res.links);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load affiliate links");
    }
  }, [user, apiRequest]);

  useEffect(() => {
    loadLinks();
  }, [loadLinks]);

  const handleCopy = async (id: string, shortCode: string) => {
    await navigator.clipboard.writeText(getShareableTrackingUrl(shortCode));
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleToggle = async (link: AffiliateLinkItem) => {
    try {
      await apiRequest(`/api/creator/links/${link.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !link.isActive }),
      });
      await loadLinks();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update link");
    }
  };

  const handleDelete = async (linkId: string) => {
    try {
      await apiRequest(`/api/creator/links/${linkId}`, { method: "DELETE" });
      await loadLinks();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete link");
    }
  };

  return (
    <AppShell
      role="CREATOR"
      title="Affiliate Links"
      subtitle="Share your tracked affiliate links across Instagram, YouTube, and Auto DM campaigns."
      navItems={CREATOR_NAV_ITEMS}
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {links.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-400">
          No affiliate links generated yet. Visit the Product Catalog to create your first link.
        </div>
      ) : (
        <div className="space-y-3">
          {links.map((link) => {
            const shareUrl = getShareableTrackingUrl(link.shortCode);
            return (
              <div
                key={link.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-sm font-semibold text-white">{link.product.title}</h3>
                    <span className="text-xs text-slate-400">by {link.product.brand.companyName}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                        link.isActive
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                          : "bg-slate-700/40 text-slate-400 border-slate-600"
                      }`}
                    >
                      {link.isActive ? "ACTIVE" : "PAUSED"}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-indigo-300 mt-1">{shareUrl}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Clicks: <strong className="text-white">{link._count.clickLogs}</strong>
                    {link.utmCampaign ? ` · Campaign: ${link.utmCampaign}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCopy(link.id, link.shortCode)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 hover:bg-slate-800 transition"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedId === link.id ? "Copied" : "Copy"}
                  </button>
                  <button
                    onClick={() => handleToggle(link)}
                    className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 hover:bg-slate-800 transition"
                  >
                    {link.isActive ? "Pause" : "Activate"}
                  </button>
                  <button
                    onClick={() => handleDelete(link.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition"
                    title="Delete link"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
