"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Bot, Play, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { AffiliateLinkItem, CREATOR_NAV_ITEMS } from "@/lib/creator";

interface InstagramMediaItem {
  id: string;
  caption: string;
  mediaType: string;
  permalink: string;
}

interface AutoDmConfigItem {
  id: string;
  instagramMediaId: string;
  mediaCaption: string | null;
  triggerKeywords: string[];
  publicReplyText: string;
  dmTemplateText: string;
  isActive: boolean;
  affiliateLink: {
    id: string;
    shortCode: string;
    product: { title: string };
  };
}

export default function CreatorAutomationsPage() {
  const { user, apiRequest } = useAuth();
  const [mediaList, setMediaList] = useState<InstagramMediaItem[]>([]);
  const [links, setLinks] = useState<AffiliateLinkItem[]>([]);
  const [automations, setAutomations] = useState<AutoDmConfigItem[]>([]);

  const [selectedMediaId, setSelectedMediaId] = useState("");
  const [affiliateLinkId, setAffiliateLinkId] = useState("");
  const [keywordsInput, setKeywordsInput] = useState("link, price, buy");
  const [publicReplyText, setPublicReplyText] = useState("Sent you the link in DM!");
  const [dmTemplateText, setDmTemplateText] = useState("Hey! Here is the product link you asked for: {{link}}");

  const [testComment, setTestComment] = useState("Can you send the link please?");
  const [simResult, setSimResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user) return;
    try {
      const [mediaRes, linksRes, autoRes] = await Promise.all([
        apiRequest<{ media: InstagramMediaItem[] }>("/api/creator/automations/media"),
        apiRequest<{ links: AffiliateLinkItem[] }>("/api/creator/links"),
        apiRequest<{ automations: AutoDmConfigItem[] }>("/api/creator/automations"),
      ]);
      setMediaList(mediaRes.media);
      setLinks(linksRes.links);
      setAutomations(autoRes.automations);
      if (mediaRes.media.length > 0 && !selectedMediaId) {
        setSelectedMediaId(mediaRes.media[0].id);
      }
      if (linksRes.links.length > 0 && !affiliateLinkId) {
        setAffiliateLinkId(linksRes.links[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load automation data");
    }
  }, [user, apiRequest, selectedMediaId, affiliateLinkId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const media = mediaList.find((m) => m.id === selectedMediaId);
    const triggerKeywords = keywordsInput
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);

    try {
      await apiRequest("/api/creator/automations", {
        method: "POST",
        body: JSON.stringify({
          affiliateLinkId,
          instagramMediaId: selectedMediaId,
          mediaCaption: media?.caption ?? "",
          triggerKeywords,
          publicReplyText,
          dmTemplateText,
        }),
      });
      setMessage("Auto DM & comment reply automation saved.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save automation");
    }
  };

  const handleToggle = async (item: AutoDmConfigItem) => {
    try {
      await apiRequest(`/api/creator/automations/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update automation");
    }
  };

  const handleDelete = async (configId: string) => {
    try {
      await apiRequest(`/api/creator/automations/${configId}`, { method: "DELETE" });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete automation");
    }
  };

  const handleSimulate = async (configId: string) => {
    setError(null);
    setSimResult(null);
    try {
      const res = await apiRequest<{
        matched: boolean;
        matchedKeyword: string | null;
        dmMessage?: string;
      }>(`/api/creator/automations/${configId}/simulate`, {
        method: "POST",
        body: JSON.stringify({ commentText: testComment }),
      });
      if (!res.matched) {
        setSimResult(`No trigger keyword matched for comment "${testComment}".`);
      } else {
        setSimResult(`Matched "${res.matchedKeyword}"! Dispatched reply & DM: ${res.dmMessage}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed");
    }
  };

  return (
    <AppShell
      role="CREATOR"
      title="Auto DM & Comment Reply"
      subtitle="Automatically reply to Instagram comments and DM your affiliate link when trigger keywords match."
      navItems={CREATOR_NAV_ITEMS}
    >
      {message && (
        <div className="mb-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          {message}
        </div>
      )}
      {simResult && (
        <div className="mb-4 rounded-lg border border-indigo-500/40 bg-indigo-500/10 p-3 text-xs text-indigo-200">
          {simResult}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <h2 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <Bot className="h-4 w-4 text-indigo-400" />
            Configure Automation
          </h2>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Instagram Post / Reel</label>
              <select
                required
                value={selectedMediaId}
                onChange={(e) => setSelectedMediaId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                {mediaList.map((m) => (
                  <option key={m.id} value={m.id}>
                    [{m.mediaType}] {m.caption.slice(0, 48)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Affiliate Link</label>
              <select
                required
                value={affiliateLinkId}
                onChange={(e) => setAffiliateLinkId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                {links.length === 0 ? (
                  <option value="">Generate an affiliate link first</option>
                ) : (
                  links.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.product.title} (/r/{l.shortCode})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Trigger Keywords (comma-separated)</label>
              <input
                type="text"
                required
                value={keywordsInput}
                onChange={(e) => setKeywordsInput(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Public Comment Reply</label>
              <input
                type="text"
                required
                value={publicReplyText}
                onChange={(e) => setPublicReplyText(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">DM Template (use {"{{link}}"})</label>
              <textarea
                rows={3}
                required
                value={dmTemplateText}
                onChange={(e) => setDmTemplateText(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={links.length === 0 || !selectedMediaId}
              className="w-full py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-500 disabled:opacity-50 transition"
            >
              Save Automation
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex items-center gap-3">
            <input
              type="text"
              value={testComment}
              onChange={(e) => setTestComment(e.target.value)}
              placeholder="Sample Instagram comment to test..."
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <span className="text-xs text-slate-400">Test comment text</span>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="text-base font-semibold text-white mb-4">Active Automations ({automations.length})</h2>
            {automations.length === 0 ? (
              <p className="text-sm text-slate-400">No Auto DM rules configured yet.</p>
            ) : (
              <div className="space-y-3">
                {automations.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-white">{item.affiliateLink.product.title}</p>
                        <p className="text-xs text-slate-400">
                          Media: <span className="font-mono">{item.instagramMediaId}</span> · Keywords:{" "}
                          <span className="text-indigo-300">{item.triggerKeywords.join(", ")}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleSimulate(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600/20 border border-indigo-500/40 text-xs text-indigo-300 hover:bg-indigo-600/30"
                        >
                          <Play className="h-3 w-3" />
                          Test
                        </button>
                        <button
                          onClick={() => handleToggle(item)}
                          className="px-2.5 py-1 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
                        >
                          {item.isActive ? "Pause" : "Activate"}
                        </button>
                        <button
                          onClick={() => handleDelete(item.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-400">Reply: &ldquo;{item.publicReplyText}&rdquo;</p>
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
