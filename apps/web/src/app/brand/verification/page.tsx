"use client";

import { FormEvent, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { BRAND_NAV_ITEMS, BrandProfile, statusBadgeClass } from "@/lib/brand";

export default function BrandVerificationPage() {
  const { user, apiRequest } = useAuth();
  const [profile, setProfile] = useState<BrandProfile | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ brand: BrandProfile }>("/api/brand/profile")
      .then(({ brand }) => {
        setProfile(brand);
        setCompanyName(brand.companyName ?? "");
        setWebsite(brand.website ?? "");
        setDescription(brand.description ?? "");
        setLogoUrl(brand.logoUrl ?? "");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load profile"));
  }, [user, apiRequest]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiRequest<{ brand: BrandProfile }>("/api/brand/profile", {
        method: "PUT",
        body: JSON.stringify({ companyName, website, description, logoUrl }),
      });
      setProfile(res.brand);
      setMessage("Brand verification profile updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      role="BRAND"
      title="Brand Verification & Onboarding"
      subtitle="Submit your brand details for admin verification before publishing products."
      navItems={BRAND_NAV_ITEMS}
    >
      <div className="max-w-2xl rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-white">Company Details</h2>
          {profile && (
            <span className={`px-3 py-1 rounded-full border text-xs font-semibold ${statusBadgeClass(profile.verificationStatus)}`}>
              {profile.verificationStatus}
            </span>
          )}
        </div>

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
            <label className="block text-xs font-medium text-slate-300 mb-1">Company Name *</label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              placeholder="Acme Skincare Inc."
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Website URL</label>
            <input
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              placeholder="https://example.com"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Logo URL</label>
            <input
              type="url"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              placeholder="https://example.com/logo.png"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Brand Description</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              placeholder="Tell creators and admins about your brand and product catalog..."
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 disabled:opacity-50 transition"
          >
            {saving ? "Saving..." : "Save Verification Profile"}
          </button>
        </form>
      </div>
    </AppShell>
  );
}
