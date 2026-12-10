"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { BRAND_NAV_ITEMS, BrandProduct, statusBadgeClass } from "@/lib/brand";

export default function BrandProductsPage() {
  const { user, apiRequest } = useAuth();
  const [products, setProducts] = useState<BrandProduct[]>([]);
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [productUrl, setProductUrl] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [bulkJson, setBulkJson] = useState("");
  const [showBulk, setShowBulk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadProducts = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ products: BrandProduct[] }>("/api/brand/products");
      setProducts(res.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load products");
    }
  }, [user, apiRequest]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await apiRequest("/api/brand/products", {
        method: "POST",
        body: JSON.stringify({ title, price: Number(price), currency, productUrl, category, description }),
      });
      setTitle("");
      setPrice("");
      setProductUrl("");
      setCategory("");
      setDescription("");
      setMessage("Product submitted for admin approval.");
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create product");
    }
  };

  const handleBulkImport = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const parsed = JSON.parse(bulkJson);
      const items = Array.isArray(parsed) ? parsed : parsed.products;
      const res = await apiRequest<{ importedCount: number }>("/api/brand/products/import", {
        method: "POST",
        body: JSON.stringify({ products: items }),
      });
      setBulkJson("");
      setShowBulk(false);
      setMessage(`Imported ${res.importedCount} products for admin review.`);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid JSON or import failed");
    }
  };

  const handleDelete = async (productId: string) => {
    setError(null);
    try {
      await apiRequest(`/api/brand/products/${productId}`, { method: "DELETE" });
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete product");
    }
  };

  return (
    <AppShell
      role="BRAND"
      title="Brand Product Catalog"
      subtitle="Add or bulk-import products. Approved products become available to creators."
      navItems={BRAND_NAV_ITEMS}
    >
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white">{showBulk ? "Bulk JSON Import" : "Add Product"}</h2>
            <button
              type="button"
              onClick={() => setShowBulk(!showBulk)}
              className="text-xs text-emerald-400 hover:underline"
            >
              {showBulk ? "Single Product Form" : "Bulk Import JSON"}
            </button>
          </div>

          {showBulk ? (
            <form onSubmit={handleBulkImport} className="space-y-3">
              <textarea
                rows={8}
                required
                value={bulkJson}
                onChange={(e) => setBulkJson(e.target.value)}
                placeholder='[{"title":"Serum","price":49.99,"currency":"USD","productUrl":"https://example.com/serum"}]'
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-xs font-mono text-white focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 transition"
              >
                Import Products
              </button>
            </form>
          ) : (
            <form onSubmit={handleCreate} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Product Title *"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Price *"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
                <input
                  type="text"
                  maxLength={3}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <input
                type="url"
                required
                placeholder="Product URL *"
                value={productUrl}
                onChange={(e) => setProductUrl(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Category (e.g. Skincare)"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              <textarea
                rows={3}
                placeholder="Description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 transition"
              >
                Add Product
              </button>
            </form>
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <h2 className="text-base font-semibold text-white mb-4">Your Products ({products.length})</h2>
          {products.length === 0 ? (
            <p className="text-sm text-slate-400">No products added yet.</p>
          ) : (
            <div className="space-y-3">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="text-sm font-semibold text-white">{product.title}</h3>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusBadgeClass(product.approvalStatus)}`}>
                        {product.approvalStatus}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      {product.currency} {Number(product.price).toFixed(2)}
                      {product.category ? ` · ${product.category}` : ""}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDelete(product.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition"
                    title="Delete product"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
