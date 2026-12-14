"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Youtube } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { CREATOR_NAV_ITEMS, CreatorProfile } from "@/lib/creator";

interface SocialConnection {
  provider: "YOUTUBE" | "INSTAGRAM";
  providerAccountId: string;
  channelTitle: string | null;
  subscriberCount: number | null;
  status: "CONNECTED" | "RECONNECT_NEEDED" | "DISCONNECTED";
  lastError: string | null;
}

export default function CreatorProfilePage() {
  const { user, apiRequest } = useAuth();
  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [instagramHandle, setInstagramHandle] = useState("");
  const [instagramId, setInstagramId] = useState("");
  const [youtubeChannelId, setYoutubeChannelId] = useState("");
  const [connections, setConnections] = useState<SocialConnection[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (!user) return;
    try {
      const [profRes, socialRes] = await Promise.all([
        apiRequest<{ profile: CreatorProfile }>("/api/creator/profile"),
        apiRequest<{ connections: SocialConnection[] }>("/api/social/status"),
      ]);
      const p = profRes.profile;
      if (p) {
        setName(p.name ?? "");
        setAvatarUrl(p.avatarUrl ?? "");
        setInstagramHandle(p.instagramHandle ?? "");
        setInstagramId(p.instagramId ?? "");
        setYoutubeChannelId(p.youtubeChannelId ?? "");
      }
      setConnections(socialRes.connections ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load profile");
    }
  }, [user, apiRequest]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await apiRequest("/api/creator/profile", {
        method: "PUT",
        body: JSON.stringify({
          name,
          avatarUrl,
          instagramHandle,
          instagramId,
          youtubeChannelId,
        }),
      });
      setMessage("Creator profile and social connections saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  const handleConnectYoutube = async () => {
    setError(null);
    try {
      const res = await apiRequest<{ authUrl: string }>("/api/social/youtube/connect", {
        method: "POST",
        body: JSON.stringify({ includeAutoReplyScope: true }),
      });
      window.location.href = res.authUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start YouTube OAuth");
    }
  };

  const ytConn = connections.find((c) => c.provider === "YOUTUBE");

  return (
    <AppShell
      role="CREATOR"
      title="Creator Profile & Social Connections"
      subtitle="Connect your YouTube channel (OAuth) and Instagram account for attribution and automations."
      navItems={CREATOR_NAV_ITEMS}
    >
      <div className="max-w-2xl space-y-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center">
              <Youtube className="h-5 w-5 text-red-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">YouTube Channel Connection</h2>
              {ytConn ? (
                <p className="text-xs text-slate-400 mt-1">
                  {ytConn.channelTitle ?? ytConn.providerAccountId} ·{" "}
                  <span
                    className={
                      ytConn.status === "CONNECTED" ? "text-emerald-400 font-semibold" : "text-amber-400 font-semibold"
                    }
                  >
                    {ytConn.status}
                  </span>
                </p>
              ) : (
                <p className="text-xs text-slate-400 mt-1">Not connected yet</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleConnectYoutube}
            className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-500 transition"
          >
            {ytConn?.status === "CONNECTED" ? "Reconnect YouTube" : "Connect YouTube"}
          </button>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          {message && (
            <div className="mb-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
              {message}
            </div>
          )}
          {error && (
            <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Display Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Avatar URL</label>
              <input
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://example.com/avatar.jpg"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Instagram Handle</label>
                <input
                  type="text"
                  value={instagramHandle}
                  onChange={(e) => setInstagramHandle(e.target.value)}
                  placeholder="@creator_handle"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Instagram Account ID</label>
                <input
                  type="text"
                  value={instagramId}
                  onChange={(e) => setInstagramId(e.target.value)}
                  placeholder="IG Business / Creator ID"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">YouTube Channel ID</label>
              <input
                type="text"
                value={youtubeChannelId}
                onChange={(e) => setYoutubeChannelId(e.target.value)}
                placeholder="UC..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-500 disabled:opacity-50 transition"
            >
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
