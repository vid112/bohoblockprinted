"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, FileText, Pencil, Plus, Search, Trash2 } from "lucide-react";
import type { PublicBlogPost } from "@/lib/blog-data";
import { BLOG_TIME_ZONE, blogPublicationStatus } from "@/lib/blog-schedule";

type ListPost = Pick<PublicBlogPost, "title" | "slug" | "excerpt" | "author" | "category" | "featuredImage" | "imageAlt" | "publishedAt" | "updatedAt" | "relatedProduct"> & {
  _id: string;
  isPublished: boolean;
};

const date = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: BLOG_TIME_ZONE });
const publishDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: BLOG_TIME_ZONE });
const badges = {
  published: { label: "Published", color: "bg-emerald-50 text-emerald-800" },
  scheduled: { label: "Scheduled", color: "bg-blue-50 text-blue-800" },
  draft: { label: "Draft", color: "bg-amber-50 text-amber-800" },
};

export default function AdminBlogPage() {
  const [posts, setPosts] = useState<ListPost[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/admin/blog", { signal: controller.signal, cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load blogs.");
        setPosts(data.posts);
      } catch {
        if (!controller.signal.aborted) setError("Could not load blogs. Refresh to try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  async function remove(post: ListPost) {
    if (!confirm(`Delete “${post.title}”?`)) return;
    setDeleting(post._id);
    setError("");
    try {
      const response = await fetch(`/api/admin/blog/${post._id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete the blog.");
      setPosts((current) => current.filter((item) => item._id !== post._id));
    } catch {
      setError("Could not delete the blog. Please try again.");
    } finally {
      setDeleting(null);
    }
  }

  const search = query.trim().toLowerCase();
  const visible = posts.map((post) => ({
    ...post,
    image: post.featuredImage || post.relatedProduct?.images[0],
    publication: blogPublicationStatus(post),
  })).filter((post) => {
    const matchesStatus = status === "all" || post.publication === status;
    return matchesStatus && [post.title, post.slug, post.excerpt].some((value) => value.toLowerCase().includes(search));
  });

  return (
    <section className="mx-auto max-w-screen-2xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-950">Blogs</h1>
          <p className="mt-1 text-sm text-gray-600">Manage drafts and published articles.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm font-semibold">
          <Link href="/blog" className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 hover:bg-gray-50">View Blogs</Link>
          <Link href="/admin/blog/new" className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-white hover:bg-brand-800"><Plus size={17} /> Add New Blog</Link>
        </div>
      </header>

      <div className="flex flex-wrap gap-3 rounded-xl border border-gray-200 bg-white p-3">
        <label className="flex min-w-48 flex-1 items-center gap-2 rounded-lg border border-gray-200 px-3 text-gray-500 focus-within:border-brand-600">
          <Search size={17} />
          <input aria-label="Search blogs" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by title, slug, or excerpt" className="w-full py-2.5 text-sm text-gray-900 outline-none" />
        </label>
        <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm">
          <option value="all">All statuses</option>
          <option value="published">Published</option>
          <option value="scheduled">Scheduled</option>
          <option value="draft">Draft</option>
        </select>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center justify-between gap-4 px-5 py-4">
          <h2 className="font-semibold">Blog Library</h2>
          <p className="text-sm text-gray-500">{loading ? "Loading…" : `${visible.length} ${visible.length === 1 ? "blog" : "blogs"}`}</p>
        </div>
        {visible.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-y border-gray-100 bg-gray-50 text-xs text-gray-600">
                <tr>{["Blog", "Category", "Author", "Status", "Publish time (IST)", "Updated", "Actions"].map((label) => <th key={label} scope="col" className="px-4 py-3 font-semibold last:text-right">{label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visible.map((post) => (
                  <tr key={post._id} className="hover:bg-gray-50/70">
                    <td className="min-w-60 px-4 py-3">
                      <Link href={`/admin/blog/${post._id}/edit`} className="flex items-center gap-3 hover:text-brand-700">
                        {post.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={post.image} alt="" loading="lazy" className="h-11 w-14 shrink-0 rounded-md bg-gray-100 object-cover" />
                        ) : <FileText size={20} className="shrink-0 text-gray-400" />}
                        <div className="min-w-0">
                          <span className="block font-semibold">{post.title}</span>
                          <span className="mt-0.5 block break-all text-xs text-gray-500">/blog/{post.slug}</span>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{post.category || "—"}</td>
                    <td className="px-4 py-3 text-gray-600">{post.author}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${badges[post.publication].color}`}>{badges[post.publication].label}</span></td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">{post.publication !== "draft" && post.publishedAt ? publishDate.format(new Date(post.publishedAt)) : "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">{post.updatedAt ? date.format(new Date(post.updatedAt)) : "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {post.publication === "published" && <Link href={`/blog/${post.slug}`} target="_blank" aria-label={`View ${post.title}`} title="View live post" className="rounded-md p-2 hover:bg-gray-100"><ExternalLink size={16} /></Link>}
                        <Link href={`/admin/blog/${post._id}/edit`} aria-label={`Edit ${post.title}`} title="Edit" className="rounded-md p-2 hover:bg-gray-100"><Pencil size={16} /></Link>
                        <button disabled={deleting !== null} onClick={() => remove(post)} aria-label={`Delete ${post.title}`} title="Delete" className="rounded-md p-2 text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !loading && !error && <p className="border-t border-gray-100 px-5 py-14 text-center text-sm text-gray-500">{posts.length ? "No blogs match your filters." : "No posts yet. Add a new blog to get started."}</p>}
      </div>
    </section>
  );
}
