"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Bot, Play, Trash2, Youtube } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { AffiliateLinkItem, CREATOR_NAV_ITEMS } from "@/lib/creator";

interface InstagramMediaItem {
  id: string;
  caption: string;
  mediaType: string;
}

interface YoutubeVideo {
  id: string;
  title: string;
}

interface AutoDmConfigItem {
  id: string;
  instagramMediaId: string;
  triggerKeywords: string[];
  publicReplyText: string;
  isActive: boolean;
  affiliateLink: { shortCode: string; product: { title: string } };
}

interface YoutubeAutoReplyItem {
  id: string;
  videoId: string;
  videoTitle: string | null;
  shortCode: string;
  triggerKeywords: string[];
  replyTemplates: string[];
  dailyQuotaCap: number;
}

export default function CreatorAutomationsPage() {
  const { user, apiRequest } = useAuth();
  const [tab, setTab] = useState<"INSTAGRAM" | "YOUTUBE">("INSTAGRAM");

  const [mediaList, setMediaList] = useState<InstagramMediaItem[]>([]);
  const [videos, setVideos] = useState<YoutubeVideo[]>([]);
  const [links, setLinks] = useState<AffiliateLinkItem[]>([]);
  const [automations, setAutomations] = useState<AutoDmConfigItem[]>([]);
  const [ytConfigs, setYtConfigs] = useState<YoutubeAutoReplyItem[]>([]);

  const [selectedMediaId, setSelectedMediaId] = useState("");
  const [selectedVideoId, setSelectedVideoId] = useState("");
  const [affiliateLinkId, setAffiliateLinkId] = useState("");
  const [keywordsInput, setKeywordsInput] = useState("link, price, buy");
  const [publicReplyText, setPublicReplyText] = useState("Sent you the link in DM!");
  const [dmTemplateText, setDmTemplateText] = useState("Hey! Here is the product link you asked for: {{link}}");
  const [ytRepliesText, setYtRepliesText] = useState("Link: {{link}}\nGrab it here: {{link}}");

  const [testComment, setTestComment] = useState("Can you send the link please?");
  const [simResult, setSimResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user) return;
    try {
      const [mediaRes, vidRes, linksRes, autoRes, ytRes] = await Promise.all([
        apiRequest<{ media: InstagramMediaItem[] }>("/api/creator/automations/media"),
        apiRequest<{ videos: YoutubeVideo[] }>("/api/social/youtube/videos").catch(() => ({ videos: [] })),
        apiRequest<{ links: AffiliateLinkItem[] }>("/api/creator/links"),
        apiRequest<{ automations: AutoDmConfigItem[] }>("/api/creator/automations"),
        apiRequest<{ configs: YoutubeAutoReplyItem[] }>("/api/creator/automations/youtube").catch(() => ({ configs: [] })),
      ]);
      setMediaList(mediaRes.media);
      setVideos(vidRes.videos ?? []);
      setLinks(linksRes.links);
      setAutomations(autoRes.automations);
      setYtConfigs(ytRes.configs ?? []);
      if (mediaRes.media.length > 0 && !selectedMediaId) setSelectedMediaId(mediaRes.media[0].id);
      if ((vidRes.videos ?? []).length > 0 && !selectedVideoId) setSelectedVideoId(vidRes.videos[0].id);
      if (linksRes.links.length > 0 && !affiliateLinkId) setAffiliateLinkId(linksRes.links[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load automations");
    }
  }, [user, apiRequest, selectedMediaId, selectedVideoId, affiliateLinkId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateIg = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await apiRequest("/api/creator/automations", {
        method: "POST",
        body: JSON.stringify({
          affiliateLinkId,
          instagramMediaId: selectedMediaId,
          triggerKeywords: keywordsInput.split(",").map((k) => k.trim()).filter(Boolean),
          publicReplyText,
          dmTemplateText,
        }),
      });
      setMessage("Instagram Auto DM automation saved.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save Instagram automation");
    }
  };

  const handleCreateYt = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const vid = videos.find((v) => v.id === selectedVideoId);
    try {
      await apiRequest("/api/creator/automations/youtube", {
        method: "POST",
        body: JSON.stringify({
          affiliateLinkId,
          videoId: selectedVideoId,
          videoTitle: vid?.title,
          triggerKeywords: keywordsInput.split(",").map((k) => k.trim()).filter(Boolean),
          replyTemplates: ytRepliesText.split("\n").map((t) => t.trim()).filter(Boolean),
        }),
      });
      setMessage("YouTube Comment Auto-Reply rule saved.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save YouTube automation");
    }
  };

  const handleSimulateIg = async (configId: string) => {
    setError(null);
    setSimResult(null);
    const res = await apiRequest<{ matched: boolean; matchedKeyword: string | null; dmMessage?: string }>(
      `/api/creator/automations/${configId}/simulate`,
      { method: "POST", body: JSON.stringify({ commentText: testComment }) }
    );
    setSimResult(
      res.matched
        ? `IG Matched "${res.matchedKeyword}" → DM: ${res.dmMessage}`
        : `No trigger keyword matched "${testComment}".`
    );
  };

  const handlePollYt = async (configId: string) => {
    setError(null);
    setSimResult(null);
    const res = await apiRequest<{ replied: Array<{ replyText: string; matchedKeyword: string }> }>(
      `/api/creator/automations/youtube/${configId}/poll`,
      { method: "POST", body: JSON.stringify({ sampleComment: testComment }) }
    );
    setSimResult(
      res.replied.length > 0
        ? `YT Matched "${res.replied[0].matchedKeyword}" → Public Reply: ${res.replied[0].replyText}`
        : `No whole-word keyword matched "${testComment}".`
    );
  };

  return (
    <AppShell
      role="CREATOR"
      title="Automation Studio (IG Auto DM & YouTube Auto-Reply)"
      subtitle="Automate Instagram DMs (P5) and YouTube public comment replies (9.4)."
      navItems={CREATOR_NAV_ITEMS}
    >
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setTab("INSTAGRAM")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border ${
            tab === "INSTAGRAM"
              ? "bg-indigo-600 border-indigo-500 text-white"
              : "bg-slate-900 border-slate-700 text-slate-300"
          }`}
        >
          <Bot className="h-4 w-4" />
          Instagram Auto DM
        </button>
        <button
          onClick={() => setTab("YOUTUBE")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border ${
            tab === "YOUTUBE"
              ? "bg-red-600 border-red-500 text-white"
              : "bg-slate-900 border-slate-700 text-slate-300"
          }`}
        >
          <Youtube className="h-4 w-4" />
          YouTube Auto-Reply (9.4)
        </button>
      </div>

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
          <h2 className="text-base font-semibold text-white mb-4">
            {tab === "INSTAGRAM" ? "New Instagram Auto DM" : "New YouTube Auto-Reply"}
          </h2>

          <form onSubmit={tab === "INSTAGRAM" ? handleCreateIg : handleCreateYt} className="space-y-3">
            {tab === "INSTAGRAM" ? (
              <div>
                <label className="block text-xs text-slate-400 mb-1">Instagram Post / Reel</label>
                <select
                  value={selectedMediaId}
                  onChange={(e) => setSelectedMediaId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  {mediaList.map((m) => (
                    <option key={m.id} value={m.id}>
                      [{m.mediaType}] {m.caption.slice(0, 44)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs text-slate-400 mb-1">YouTube Video</label>
                <select
                  value={selectedVideoId}
                  onChange={(e) => setSelectedVideoId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  {videos.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-400 mb-1">Affiliate Link</label>
              <select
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

            {tab === "INSTAGRAM" ? (
              <>
                <input
                  type="text"
                  required
                  value={publicReplyText}
                  onChange={(e) => setPublicReplyText(e.target.value)}
                  placeholder="Public comment reply"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
                <textarea
                  rows={3}
                  required
                  value={dmTemplateText}
                  onChange={(e) => setDmTemplateText(e.target.value)}
                  placeholder="DM template ({{link}})"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </>
            ) : (
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Rotating Public Reply Templates (one per line, use {"{{link}}"})
                </label>
                <textarea
                  rows={3}
                  required
                  value={ytRepliesText}
                  onChange={(e) => setYtRepliesText(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={links.length === 0}
              className="w-full py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-500 disabled:opacity-50"
            >
              Save Rule
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex items-center gap-3">
            <input
              type="text"
              value={testComment}
              onChange={(e) => setTestComment(e.target.value)}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <span className="text-xs text-slate-400">Test comment</span>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="text-base font-semibold text-white mb-4">
              {tab === "INSTAGRAM"
                ? `Instagram Automations (${automations.length})`
                : `YouTube Auto-Reply Rules (${ytConfigs.length})`}
            </h2>

            {tab === "INSTAGRAM" ? (
              automations.length === 0 ? (
                <p className="text-sm text-slate-400">No Instagram rules configured yet.</p>
              ) : (
                <div className="space-y-3">
                  {automations.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-white">{item.affiliateLink.product.title}</p>
                        <p className="text-xs text-slate-400">
                          {item.instagramMediaId} · Keywords: {item.triggerKeywords.join(", ")}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleSimulateIg(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600/20 border border-indigo-500/40 text-xs text-indigo-300"
                        >
                          <Play className="h-3 w-3" />
                          Test
                        </button>
                        <button
                          onClick={async () => {
                            await apiRequest(`/api/creator/automations/${item.id}`, { method: "DELETE" });
                            await loadAll();
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : ytConfigs.length === 0 ? (
              <p className="text-sm text-slate-400">No YouTube auto-reply rules configured yet.</p>
            ) : (
              <div className="space-y-3">
                {ytConfigs.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-white">{item.videoTitle || item.videoId}</p>
                      <p className="text-xs text-slate-400">
                        /r/{item.shortCode} · Keywords: {item.triggerKeywords.join(", ")} · Cap: {item.dailyQuotaCap}/day
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handlePollYt(item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600/20 border border-red-500/40 text-xs text-red-300"
                      >
                        <Play className="h-3 w-3" />
                        Poll &amp; Test
                      </button>
                      <button
                        onClick={async () => {
                          await apiRequest(`/api/creator/automations/youtube/${item.id}`, { method: "DELETE" });
                          await loadAll();
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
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
