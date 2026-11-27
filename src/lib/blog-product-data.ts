import { Product } from "@/models/Product";
import "@/models/Category";
import { PRODUCT_IMAGE_FILTER } from "@/lib/image-utils";
import type { BlogProduct } from "@/lib/blog-product";

export async function findBlogProducts(slugs: (string | undefined)[]) {
  const unique = [...new Set(slugs.filter(Boolean))];
  if (!unique.length) return new Map<string, BlogProduct>();
  const products = await Product.find({ slug: { $in: unique }, isActive: true, ...PRODUCT_IMAGE_FILTER })
    .select("slug name images imageAltTexts category")
    .populate<{ category: NonNullable<BlogProduct["category"]> | null }>({
      path: "category",
      select: "slug name",
      match: { isActive: true },
    })
    .lean();
  return new Map(products.map((product) => [product.slug, product]));
}

export async function attachBlogProducts<T extends { relatedProductSlug?: string }>(posts: T[]) {
  const products = await findBlogProducts(posts.map((post) => post.relatedProductSlug));
  return posts.map((post) => ({
    ...post,
    relatedProduct: products.get(post.relatedProductSlug || "") || null,
  }));
}
