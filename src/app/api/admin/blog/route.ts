import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { connectDB } from "@/lib/db";
import { slugify } from "@/lib/utils";
import { BlogPost } from "@/models/BlogPost";
import { blogPostSchema } from "@/lib/blog-validation";
import { attachBlogProducts, findBlogProducts } from "@/lib/blog-product-data";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  await connectDB();
  const posts = await BlogPost.find()
    .select("title slug excerpt featuredImage imageAlt author category relatedProductSlug isPublished publishedAt updatedAt")
    .sort({ updatedAt: -1 }).lean();
  return NextResponse.json({ posts: await attachBlogProducts(posts) });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  try {
    const { scheduledAt, ...data } = blogPostSchema.parse(await request.json());
    await connectDB();
    const slug = slugify(data.slug || data.title);
    if (!slug) return NextResponse.json({ error: "Enter a valid slug." }, { status: 400 });
    if (data.relatedProductSlug && !(await findBlogProducts([data.relatedProductSlug])).has(data.relatedProductSlug)) {
      return NextResponse.json({ error: "The selected product is unavailable. Choose another product." }, { status: 400 });
    }
    if (await BlogPost.exists({ slug })) return NextResponse.json({ error: "A post with this slug already exists" }, { status: 400 });
    const publishedAt = data.isPublished ? new Date(scheduledAt ?? Date.now()) : undefined;
    const post = await BlogPost.create({ ...data, slug, publishedAt });
    revalidatePath("/blog"); revalidatePath(`/blog/${slug}`); revalidatePath("/sitemap.xml");
    return NextResponse.json({ post }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.errors[0].message }, { status: 400 });
    console.error("Blog post create error:", error);
    return NextResponse.json({ error: "Failed to create blog post" }, { status: 500 });
  }
}
