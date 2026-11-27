"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye } from "lucide-react";
import { ImageUpload } from "@/components/admin/ImageUpload";
import { BlogRichText } from "@/components/admin/BlogRichText";
import { BlogPreview } from "@/components/admin/BlogPreview";
import { BlogProductPicker } from "@/components/admin/BlogProductPicker";
import type { BlogProduct } from "@/lib/blog-product";
import { legacyBlogToHtml } from "@/lib/blog-content";
import { blogPublicationStatus, parseBlogScheduleInput, toBlogScheduleInput } from "@/lib/blog-schedule";
import { slugify } from "@/lib/utils";
import type { PublicBlogPost } from "@/lib/blog-data";

const EMPTY = {
  title: "", slug: "", excerpt: "", featuredImage: "", imageAlt: "",
  author: "BOHOBLOCKPRINTED", category: "", relatedCategorySlug: "", relatedProductSlug: "", tags: "",
  metaTitle: "", metaDescription: "", focusKeyword: "", keywords: "",
  canonicalUrl: "", index: true, follow: true, ogTitle: "", ogDescription: "",
  ogImage: "", twitterTitle: "", twitterDescription: "", twitterImage: "",
};
type BlogFields = typeof EMPTY;
type TextField = { [K in keyof BlogFields]: BlogFields[K] extends string ? K : never }[keyof BlogFields];

const control = "mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-950 outline-none placeholder:text-gray-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-100";
const panel = "min-w-0 space-y-4 rounded-xl border border-gray-200 bg-white p-4 sm:p-5";

function splitList(value: string) {
  return [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))];
}

export function BlogEditor({ id }: { id?: string }) {
  const router = useRouter();
  const [fields, setFields] = useState<BlogFields>(EMPTY);
  const [initialContent, setInitialContent] = useState("");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(Boolean(id));
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [publication, setPublication] = useState<"draft" | "published" | "scheduled">("draft");
  const [scheduleTime, setScheduleTime] = useState("");
  const [relatedProduct, setRelatedProduct] = useState<BlogProduct | null>(null);
  const isPublished = publication !== "draft";
  const needsImageAlt = isPublished && Boolean(fields.featuredImage);
  const updateContent = useCallback((value: string) => setContent(value), []);
  const update = <K extends keyof BlogFields>(key: K, value: BlogFields[K]) => {
    setFields((current) => ({ ...current, [key]: value }));
  };

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/admin/blog/${id}`, { signal: controller.signal, cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load blog.");
        const post: PublicBlogPost & { isPublished: boolean } = data.post;
        setRelatedProduct(post.relatedProduct || null);
        const status = blogPublicationStatus(post);
        setPublication(status);
        if (status === "scheduled" && post.publishedAt) setScheduleTime(toBlogScheduleInput(post.publishedAt));
        const values = Object.fromEntries(Object.entries(EMPTY).map(([key, fallback]) => [
          key, post[key as keyof typeof post] ?? fallback,
        ]));
        setFields({
          ...values as BlogFields,
          tags: (post.tags || []).join(", "),
          keywords: (post.keywords || []).join(", "),
        });
        const html = post.contentFormat === "html" ? post.content : legacyBlogToHtml(post.content);
        setInitialContent(html);
        setContent(html);
      } catch (cause) {
        if (!controller.signal.aborted) setLoadError(cause instanceof Error ? cause.message : "Could not load blog.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [id]);

  const analysis = useMemo(() => {
    if (typeof document === "undefined") return { words: 0, h1: 0, images: 0, missingAlt: 0 };
    const template = document.createElement("template");
    template.innerHTML = content.replace(/<\/(?:p|div|h[1-6]|li|td|blockquote)>|<br\s*\/?>/gi, "$& ");
    template.content.querySelectorAll("script, style").forEach((node) => node.remove());
    const text = template.content.textContent || "";
    const images = Array.from(template.content.querySelectorAll("img"));
    return {
      words: text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0,
      h1: template.content.querySelectorAll("h1").length,
      images: images.length,
      missingAlt: images.filter((image) => !image.getAttribute("alt")?.trim()).length,
    };
  }, [content]);
  const effectiveSlug = slugify(fields.slug || fields.title);
  const focus = fields.focusKeyword.trim().toLowerCase();
  const focusSlug = slugify(focus);
  const checks = [
    { label: "Focus keyword in title", good: !!focus && (fields.metaTitle || fields.title).toLowerCase().includes(focus) },
    { label: "Focus keyword in slug", good: !!focusSlug && effectiveSlug.includes(focusSlug) },
    { label: "Focus keyword in meta description", good: !!focus && fields.metaDescription.toLowerCase().includes(focus) },
    { label: "Single main H1", good: !analysis.h1, detail: analysis.h1 ? "Use H2 or lower in the article body." : "Blog title supplies the H1." },
    { label: "Images have ALT text", good: !analysis.missingAlt, detail: !analysis.images ? "No editor images." : analysis.missingAlt ? `${analysis.missingAlt} missing ALT text.` : "All editor images have ALT text." },
    { label: "SEO title length", good: fields.metaTitle.length > 0 && fields.metaTitle.length <= 60 },
    { label: "Meta description length", good: fields.metaDescription.length > 0 && fields.metaDescription.length <= 135 },
    { label: `Word count: ${analysis.words}`, good: analysis.words >= 300 },
  ];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const scheduledAt = publication === "scheduled" ? parseBlogScheduleInput(scheduleTime) : undefined;
    if (publication === "scheduled" && (!scheduledAt || Date.parse(scheduledAt) <= Date.now())) {
      setError("Choose a future date and time (IST).");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(id ? `/api/admin/blog/${id}` : "/api/admin/blog", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...fields,
          isPublished,
          scheduledAt,
          slug: effectiveSlug,
          content,
          contentFormat: "html",
          tags: splitList(fields.tags),
          keywords: splitList(fields.keywords),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save blog.");
      router.push("/admin/blog");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save blog.");
    } finally {
      setSaving(false);
    }
  }

  function input(key: TextField, label: string, options: { placeholder?: string; required?: boolean; type?: "text" | "url"; maxLength?: number; minLength?: number } = {}) {
    return (
      <label className="block text-sm font-medium text-gray-700">
        {label}
        <input {...options} value={fields[key]} onChange={(event) => update(key, event.target.value)} className={control} />
      </label>
    );
  }

  function textarea(key: TextField, label: string, maxLength: number, minLength?: number) {
    return (
      <label className="block text-sm font-medium text-gray-700">
        {label}
        <textarea rows={3} maxLength={maxLength} minLength={minLength} required={Boolean(minLength)} value={fields[key]} onChange={(event) => update(key, event.target.value)} className={control} />
      </label>
    );
  }

  return (
    <section className="mx-auto max-w-screen-2xl xl:flex xl:h-[calc(100dvh_-_4rem)] xl:min-h-0 xl:flex-col">
      <Link href="/admin/blog" className="mb-4 inline-flex shrink-0 self-start items-center gap-2 text-sm font-medium text-gray-600 hover:text-brand-700"><ArrowLeft size={16} /> All Blogs</Link>
      {loading && <p role="status" className={panel}>Loading blog…</p>}
      {loadError && <p role="alert" className={panel}>{loadError}</p>}
      {!loading && !loadError && (
        <form onSubmit={save} className="flex flex-col gap-5 xl:min-h-0 xl:flex-1">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-3xl font-bold tracking-tight text-gray-950">{id ? "Edit Blog" : "Add New Blog"}</h1>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => setPreviewOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 hover:bg-gray-50">
                <Eye size={16} /> Preview
              </button>
              <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
                Publication
                <select value={publication} onChange={(event) => setPublication(event.target.value as typeof publication)} className="rounded-lg border border-gray-300 bg-white px-3 py-2.5">
                  <option value="draft">Draft</option>
                  <option value="published">Publish now</option>
                  <option value="scheduled">Schedule</option>
                </select>
              </label>
              <button disabled={saving} className="rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60">
                {saving ? "Saving…" : publication === "scheduled" ? "Schedule Post" : isPublished ? "Save Published Post" : "Save Draft"}
              </button>
            </div>
          </header>
          {publication === "scheduled" && (
            <label className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-medium text-gray-700">
              Publish date and time (IST)
              <input type="datetime-local" required value={scheduleTime} onChange={(event) => setScheduleTime(event.target.value)} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-950" />
            </label>
          )}
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          <div className="grid items-start gap-5 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_minmax(290px,320px)] xl:grid-rows-[minmax(0,1fr)] xl:items-stretch">
            <div role="region" aria-label="Blog content" tabIndex={0} className={`${panel} xl:min-h-0 xl:overflow-y-auto xl:overscroll-contain xl:[scrollbar-gutter:stable]`}>
              <div className="grid gap-4 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                {input("title", "Title *", { required: true, minLength: 4 })}
                {input("slug", "Slug", { placeholder: effectiveSlug || "Generated from title" })}
              </div>
              {textarea("excerpt", isPublished ? "Excerpt *" : "Excerpt", 320, isPublished ? 20 : undefined)}
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-gray-700">Article content</h2>
                <div className="blog-editor-surface overflow-hidden rounded-lg border border-gray-200">
                  <BlogRichText initialContent={initialContent} onChange={updateContent} />
                </div>
              </div>
            </div>

            <aside aria-label="Blog settings" tabIndex={0} className="min-w-0 space-y-5 xl:min-h-0 xl:overflow-y-scroll xl:overscroll-contain xl:pr-2 xl:[scrollbar-gutter:stable]">
              <section className={panel}>
                <ImageUpload images={fields.featuredImage ? [fields.featuredImage] : []} label="Featured Image" helperText="Uploaded image takes priority" multiple={false} uploadEndpoint="/api/admin/blog-image" onChange={(images) => update("featuredImage", images.at(-1) || "")} />
                {fields.featuredImage && input("imageAlt", needsImageAlt ? "Featured image ALT text *" : "Featured image ALT text", { required: needsImageAlt, minLength: needsImageAlt ? 5 : undefined })}
                <BlogProductPicker
                  selected={relatedProduct}
                  selectedSlug={fields.relatedProductSlug}
                  onChange={(product) => {
                    setRelatedProduct(product);
                    update("relatedProductSlug", product?.slug || "");
                  }}
                />
                {input("relatedCategorySlug", "Related shop category slug", { placeholder: relatedProduct?.category?.slug || "Uses the selected product’s category" })}
                {input("tags", "Tags (comma separated)", { placeholder: "linen care, block print bedding" })}
                <details className="rounded-lg bg-gray-50 p-3">
                  <summary className="cursor-pointer text-sm font-semibold">Article details</summary>
                  <div className="mt-3 space-y-3">
                    {input("author", "Author", { required: true, minLength: 2 })}
                    {input("category", "Article category")}
                  </div>
                </details>
              </section>

              <section className={panel}>
                <h2 className="font-semibold text-gray-950">SEO</h2>
                {input("metaTitle", `SEO Title (${fields.metaTitle.length}/60)`, { placeholder: "SEO title", maxLength: 70 })}
                {textarea("metaDescription", `Meta Description (${fields.metaDescription.length}/135)`, 180)}
                {input("focusKeyword", "Focus Keyword", { maxLength: 160 })}
                {input("keywords", "Keywords (comma separated)")}
                {input("canonicalUrl", "Canonical URL", { type: "url", placeholder: "https://…" })}
                <div className="flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2"><input type="checkbox" checked={fields.index} onChange={(event) => update("index", event.target.checked)} className="accent-brand-700" /> Index</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={fields.follow} onChange={(event) => update("follow", event.target.checked)} className="accent-brand-700" /> Follow</label>
                </div>
                <details className="rounded-lg bg-gray-50 p-3">
                  <summary className="cursor-pointer text-sm font-semibold">Open Graph / Twitter</summary>
                  <div className="mt-3 space-y-3">
                    {input("ogTitle", "Open Graph title", { maxLength: 120 })}
                    {textarea("ogDescription", "Open Graph description", 300)}
                    {input("ogImage", "Open Graph image URL")}
                    {input("twitterTitle", "Twitter title", { maxLength: 120 })}
                    {textarea("twitterDescription", "Twitter description", 300)}
                    {input("twitterImage", "Twitter image URL")}
                  </div>
                </details>
                <ul aria-label="SEO checks" className="space-y-2">
                  {checks.map(({ label, good, detail }) => (
                    <li key={label} className="rounded-lg bg-gray-50 p-2.5 text-xs text-gray-700">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                        <span>{label}</span>
                        <span className={good ? "font-semibold text-emerald-700" : "font-semibold text-amber-800"}>{good ? "Good" : "Needs Improvement"}</span>
                      </div>
                      {detail && <p className="mt-1 text-gray-500">{detail}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            </aside>
          </div>
        </form>
      )}
      {previewOpen && <BlogPreview {...fields} relatedProduct={relatedProduct} slug={effectiveSlug} content={content} onClose={() => setPreviewOpen(false)} />}
    </section>
  );
}
