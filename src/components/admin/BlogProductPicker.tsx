"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import type { BlogProduct } from "@/lib/blog-product";

export function BlogProductPicker({ selected, selectedSlug, onChange }: {
  selected: BlogProduct | null;
  selectedSlug: string;
  onChange: (product: BlogProduct | null) => void;
}) {
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<BlogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(false);
      const params = new URLSearchParams({ sort: "newest", limit: "6" });
      if (search.trim()) params.set("search", search.trim());
      try {
        const response = await fetch(`/api/products?${params}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Could not load products.");
        const data = await response.json();
        if (!controller.signal.aborted) setProducts(data.products);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, search.trim() ? 250 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search]);

  return (
    <section aria-labelledby="blog-related-product" className="space-y-2">
      <h3 id="blog-related-product" className="text-sm font-semibold text-gray-900">Related product</h3>
      {selectedSlug && <div className="flex items-center gap-2 rounded-lg bg-brand-50 p-2 text-sm">
        <span className="min-w-0 flex-1">{selected?.name || `${selectedSlug} (unavailable)`}</span>
        <button type="button" aria-label="Remove related product" onClick={() => onChange(null)} className="rounded p-1 hover:bg-brand-100"><X size={16} /></button>
      </div>}
      <label className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 focus-within:border-brand-600">
        <Search size={16} className="shrink-0 text-gray-500" />
        <input aria-label="Search products" placeholder="Search products" value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-0 flex-1 py-2 text-sm outline-none" />
      </label>
      <p className="text-xs font-medium text-gray-500">{search.trim() ? "Search results" : "Latest products"}</p>
      {loading ? <p role="status" className="text-xs text-gray-500">Loading products…</p>
        : error ? <p role="alert" className="text-xs text-red-700">Could not load products.</p>
          : products.length ? (
            <ul className="max-h-52 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
              {products.map((product) => <li key={product.slug}>
                <button type="button" aria-pressed={selectedSlug === product.slug} onClick={() => onChange(product)} className="flex w-full items-center gap-2 px-2 py-2 text-left text-xs font-medium hover:bg-gray-50 aria-pressed:bg-brand-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={product.images[0]} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded object-cover" />
                  <span className="line-clamp-2">{product.name}</span>
                </button>
              </li>)}
            </ul>
          ) : <p className="text-xs text-gray-500">No matching products.</p>}
    </section>
  );
}
