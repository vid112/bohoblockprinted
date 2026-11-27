export type BlogProduct = {
  slug: string;
  name: string;
  images: string[];
  imageAltTexts?: string[];
  category?: { slug: string; name: string } | null;
};

export function blogProductPresentation(post: {
  featuredImage: string;
  imageAlt: string;
  relatedCategorySlug?: string;
  relatedProduct?: BlogProduct | null;
}) {
  const product = post.relatedProduct;
  const categorySlug = post.relatedCategorySlug?.trim() || product?.category?.slug;
  return {
    image: post.featuredImage || product?.images[0] || "",
    imageAlt: post.featuredImage ? post.imageAlt : product?.imageAltTexts?.[0] || product?.name || "",
    productHref: product ? `/product/${encodeURIComponent(product.slug)}` : undefined,
    categoryHref: categorySlug ? `/category/${encodeURIComponent(categorySlug)}` : undefined,
  };
}
