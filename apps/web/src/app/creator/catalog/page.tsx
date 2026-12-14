"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link2, Search } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { CatalogProduct, CREATOR_NAV_ITEMS, getShareableTrackingUrl } from "@/lib/creator";

interface YoutubeVideo {
  id: string;
  title: string;
}

export default function CreatorCatalogPage() {
  const { user, apiRequest } = useAuth();
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [videos, setVideos] = useState<YoutubeVideo[]>([]);
  const [search, setSearch] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<CatalogProduct | null>(null);
  const [platform, setPlatform] = useState<"INSTAGRAM" | "YOUTUBE" | "WEB">("INSTAGRAM");
  const [videoId, setVideoId] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [utmCampaign, setUtmCampaign] = useState("");
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = useCallback(
    async (query = "") => {
      if (!user) return;
      try {
        const qs = query ? `?search=${encodeURIComponent(query)}` : "";
        const [catRes, vidRes] = await Promise.all([
          apiRequest<{ products: CatalogProduct[] }>(`/api/creator/catalog${qs}`),
          apiRequest<{ videos: YoutubeVideo[] }>("/api/social/youtube/videos").catch(() => ({ videos: [] })),
        ]);
        setProducts(catRes.products);
        setVideos(vidRes.videos ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load catalog");
      }
    },
    [user, apiRequest]
  );

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    loadCatalog(search);
  };

  const handleGenerateLink = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setError(null);
    setCreatedUrl(null);
    try {
      const res = await apiRequest<{ link: { shortCode: string } }>("/api/creator/links", {
        method: "POST",
        body: JSON.stringify({
          productId: selectedProduct.id,
          platform,
          videoId: platform === "YOUTUBE" ? videoId : undefined,
          couponCode: couponCode.trim() || undefined,
          utmCampaign: utmCampaign.trim() || undefined,
        }),
      });
      setCreatedUrl(getShareableTrackingUrl(res.link.shortCode));
      setSelectedProduct(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate affiliate link");
    }
  };

  return (
    <AppShell
      role="CREATOR"
      title="Product Catalog"
      subtitle="Browse approved brand products and generate platform- and video-specific affiliate links."
      navItems={CREATOR_NAV_ITEMS}
    >
      <form onSubmit={handleSearch} className="flex gap-2 mb-6 max-w-xl">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products or brands..."
            className="w-full rounded-lg border border-slate-700 bg-slate-900 pl-9 pr-3 py-2 text-sm text-white"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-500 transition"
        >
          Search
        </button>
      </form>

      {createdUrl && (
        <div className="mb-6 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs text-emerald-200 flex items-center justify-between gap-4">
          <span>
            Affiliate link generated: <strong className="font-mono text-white">{createdUrl}</strong>
          </span>
          <button
            onClick={() => navigator.clipboard.writeText(createdUrl)}
            className="px-3 py-1 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-500"
          >
            Copy
          </button>
        </div>
      )}

      {error && (
        <div className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-300">
          {error}
        </div>
      )}

      {selectedProduct && (
        <div className="mb-6 rounded-2xl border border-indigo-500/40 bg-slate-900 p-6 max-w-xl">
          <h2 className="text-base font-semibold text-white mb-1">
            Generate Link for {selectedProduct.title}
          </h2>
          <p className="text-xs text-slate-400 mb-4">Brand: {selectedProduct.brand.companyName}</p>
          <form onSubmit={handleGenerateLink} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Platform</label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as "INSTAGRAM" | "YOUTUBE" | "WEB")}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  <option value="INSTAGRAM">Instagram</option>
                  <option value="YOUTUBE">YouTube</option>
                  <option value="WEB">Web / Blog</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Optional Coupon Code</label>
                <input
                  type="text"
                  placeholder="RIYA10"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            {platform === "YOUTUBE" && (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">YouTube Video (9.3)</label>
                <select
                  value={videoId}
                  onChange={(e) => setVideoId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  <option value="">All channel videos</option>
                  {videos.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <input
              type="text"
              placeholder="utm_campaign (optional)"
              value={utmCampaign}
              onChange={(e) => setUtmCampaign(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />

            <div className="flex gap-2">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500"
              >
                Create Affiliate Link
              </button>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="px-4 py-2 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {products.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-400">
          No approved products available yet. Brands and products must be approved by an Admin first.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {products.map((product) => {
            const rule = product.commissionRules[0];
            return (
              <div
                key={product.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col justify-between"
              >
                <div>
                  <p className="text-xs text-indigo-300 font-medium">{product.brand.companyName}</p>
                  <h3 className="text-base font-semibold text-white mt-1">{product.title}</h3>
                  {product.description && (
                    <p className="text-xs text-slate-400 mt-2 line-clamp-2">{product.description}</p>
                  )}
                </div>
                <div className="mt-4 pt-4 border-t border-slate-800 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-white">
                      {product.currency} {Number(product.price).toFixed(2)}
                    </p>
                    <p className="text-[11px] text-emerald-400">
                      {rule
                        ? rule.type === "PERCENTAGE"
                          ? `${rule.rate}% commission`
                          : `$${Number(rule.rate).toFixed(2)} flat`
                        : "Commission pending"}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedProduct(product)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 transition"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Get Link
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
