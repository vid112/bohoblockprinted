"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { BRAND } from "@/lib/brand";
import { blogProductPresentation, type BlogProduct } from "@/lib/blog-product";

type PreviewProps = {
  title: string;
  excerpt: string;
  featuredImage: string;
  imageAlt: string;
  relatedProduct?: BlogProduct | null;
  relatedCategorySlug?: string;
  author: string;
  category: string;
  slug: string;
  metaTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  content: string;
  onClose: () => void;
};

function searchResultUrl(canonical: string, slug: string) {
  if (canonical) {
    try {
      const url = new URL(canonical);
      if (url.protocol === "https:" || url.protocol === "http:") return url;
    } catch {
      // While the canonical URL is being edited, use the article's own URL.
    }
  }
  return slug ? new URL(`/blog/${encodeURIComponent(slug)}`, BRAND.url) : null;
}

export function BlogPreview({ onClose, content, ...post }: PreviewProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState("");
  const title = post.title.trim();
  const resultUrl = searchResultUrl(post.canonicalUrl.trim(), post.slug);
  const breadcrumb = resultUrl?.pathname.split("/").filter(Boolean).map((part) => part === "blog" ? "Blog" : part).join(" › ");
  const searchTitle = post.metaTitle.trim() || title;
  const description = post.metaDescription.trim() || post.excerpt.trim();
  const hasSearchPreview = Boolean(resultUrl || searchTitle || description);
  const searchTitleClass = "mt-2 block break-words text-xl leading-[1.3] !text-[#1a0dab]";
  const { image, imageAlt, productHref, categoryHref } = blogProductPresentation(post);
  const hasHeading = Boolean(title || post.excerpt.trim() || image || productHref || categoryHref);
  const hasByline = Boolean(post.author.trim() || post.category.trim());

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/admin/blog/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load the preview.");
        setHtml(data.html);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Could not load the preview.");
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [content]);

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="blog-preview-title" className="fixed inset-auto left-1/2 top-1/2 m-0 max-h-[92dvh] w-[calc(100%_-_2rem)] max-w-6xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-gray-200 bg-white p-0 shadow-2xl backdrop:bg-gray-950/60">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-gray-200 bg-white px-5 py-4">
        <h2 id="blog-preview-title" className="text-lg font-semibold text-gray-950">Blog Preview</h2>
        <button type="button" autoFocus aria-label="Close preview" onClick={() => dialog.current?.close()} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"><X size={20} /></button>
      </header>
      {hasSearchPreview && <section aria-labelledby="google-preview-title" className="border-b border-gray-200 bg-gray-50 p-5 sm:p-7">
        <h3 id="google-preview-title" className="text-sm font-semibold text-gray-950">Google Search Preview</h3>
        <div className="mt-3 max-w-[650px] rounded-lg border border-gray-200 bg-white p-4 [font-family:Arial,sans-serif] sm:px-5">
          <div className="flex items-center gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-[#ecedef] bg-[#f1f3f4]">
              <Image src="/favicon.png" alt="" width={18} height={18} unoptimized className="rounded-full object-contain" />
            </span>
            <div className="min-w-0">
              <p className="text-sm leading-5 !text-[#202124]">{BRAND.name}</p>
              {resultUrl && <p className="truncate text-xs leading-[18px] !text-[#4d5156]">
                {resultUrl.origin}{breadcrumb && ` › ${breadcrumb}`}
              </p>}
            </div>
          </div>
          {searchTitle && (resultUrl
            ? <a href={resultUrl.href} target="_blank" rel="noopener noreferrer" className={`${searchTitleClass} hover:underline focus-visible:underline`}>{searchTitle}</a>
            : <p className={searchTitleClass}>{searchTitle}</p>)}
          {description && <p className="mt-1 break-words text-sm leading-[22px] !text-[#4d5156]">{description}</p>}
        </div>
      </section>}
      <section aria-labelledby="public-preview-title">
        <h3 id="public-preview-title" className="border-b border-gray-100 px-5 py-3 text-sm font-semibold text-gray-950 sm:px-7">Public Page Preview</h3>
        <article className="container-app max-w-4xl py-8">
          {hasHeading && <div className={image ? "mb-8 grid items-center gap-6 md:grid-cols-2" : "mb-8"}>
            {(title || post.excerpt.trim() || productHref || categoryHref) && <div className="min-w-0">
              {title && <h1 className="break-words font-display text-4xl font-bold text-brand-950 sm:text-5xl">{title}</h1>}
              {post.excerpt.trim() && <p className="mt-3 leading-8 text-gray-600">{post.excerpt}</p>}
              {(productHref || categoryHref) && <div className="mt-5 flex flex-wrap gap-3 text-sm font-semibold">
                {productHref && <Link href={productHref} target="_blank" className="rounded-lg bg-brand-900 px-4 py-2.5 text-white">View Product</Link>}
                {categoryHref && <Link href={categoryHref} target="_blank" className="rounded-lg border border-brand-900 px-4 py-2.5 text-brand-900">View Category</Link>}
              </div>}
            </div>}
            {image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt={imageAlt} className="max-h-96 w-full rounded-xl object-contain" />
            )}
          </div>}
          {hasByline && <div className="mb-8 flex flex-wrap gap-x-5 gap-y-2 border-y border-stone-200 py-4 text-xs text-stone-500">
            {post.author.trim() && <span>By {post.author}</span>}
            {post.category.trim() && <span>{post.category}</span>}
          </div>}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {!error && html === null && <p role="status" className="text-sm text-gray-600">Loading article preview…</p>}
          {html && <div className="blog-article-content" dangerouslySetInnerHTML={{ __html: html }} />}
        </article>
      </section>
    </dialog>
  );
}
