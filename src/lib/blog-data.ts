import { connectDB } from "@/lib/db";
import { BLOG_POSTS } from "@/lib/brand";
import { BlogPost } from "@/models/BlogPost";
import { publicBlogFilter } from "@/lib/blog-schedule";
import { attachBlogProducts } from "@/lib/blog-product-data";
import type { BlogProduct } from "@/lib/blog-product";

export type PublicBlogPost = {
  _id?: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  contentFormat?: "legacy" | "html";
  featuredImage: string;
  imageAlt: string;
  author: string;
  category?: string;
  tags: string[];
  metaTitle?: string;
  metaDescription?: string;
  ogImage?: string;
  focusKeyword?: string;
  keywords?: string[];
  canonicalUrl?: string;
  index?: boolean;
  follow?: boolean;
  ogTitle?: string;
  ogDescription?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImage?: string;
  relatedCategorySlug?: string;
  relatedProductSlug?: string;
  relatedProduct?: BlogProduct | null;
  publishedAt?: string;
  updatedAt?: string;
};

function fallbackPosts(): PublicBlogPost[] {
  return BLOG_POSTS.map((post) => ({
    title: post.title,
    slug: post.slug,
    excerpt: post.description,
    content: post.sections.join("\n\n"),
    featuredImage: post.image,
    imageAlt: post.title,
    author: "BOHOBLOCKPRINTED",
    tags: post.keywords.split(",").map((value) => value.trim()),
    metaTitle: post.title,
    metaDescription: post.description,
  }));
}

export async function getPublishedBlogPosts(): Promise<PublicBlogPost[]> {
  try {
    await connectDB();
    const posts = await BlogPost.find(publicBlogFilter())
      .sort({ publishedAt: -1, createdAt: -1 })
      .lean();
    if (!posts.length) {
      const reserved = await BlogPost.distinct("slug", { slug: { $in: BLOG_POSTS.map((post) => post.slug) } });
      return fallbackPosts().filter((post) => !reserved.includes(post.slug));
    }
    return JSON.parse(JSON.stringify(await attachBlogProducts(posts))) as PublicBlogPost[];
  } catch {
    return fallbackPosts();
  }
}

export async function getPublishedBlogPost(slug: string): Promise<PublicBlogPost | null> {
  try {
    await connectDB();
    const post = await BlogPost.findOne({ slug, ...publicBlogFilter() }).lean();
    if (post) {
      const [withProduct] = await attachBlogProducts([post]);
      return JSON.parse(JSON.stringify(withProduct)) as PublicBlogPost;
    }
    if (await BlogPost.exists({ slug })) return null;
  } catch {
    // Static fallback remains available when the database is temporarily unavailable.
  }
  return fallbackPosts().find((post) => post.slug === slug) || null;
}
