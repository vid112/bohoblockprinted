import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { CTASection, PageHero } from "@/components/marketing/PublicPage";
import { getPublishedBlogPost } from "@/lib/blog-data";
import { BRAND } from "@/lib/brand";
import { legacyBlogToHtml } from "@/lib/blog-content";
import { sanitizeBlogHtml } from "@/lib/blog-sanitize";
import { blogProductPresentation } from "@/lib/blog-product";

type BlogPostPageProps = { params: Promise<{ slug: string }> };
const absolute = (value: string) => value.startsWith("http") ? value : `${BRAND.url}${value.startsWith("/") ? value : `/${value}`}`;

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedBlogPost(slug);
  if (!post) return { title: "Article not found", robots: { index: false, follow: false } };
  const canonical = post.canonicalUrl || `/blog/${post.slug}`;
  const title = post.metaTitle || post.title;
  const description = post.metaDescription || post.excerpt;
  const { image, imageAlt } = blogProductPresentation(post);
  const ogImage = post.ogImage || image;
  const twitterImage = post.twitterImage || ogImage;
  return {
    title: post.metaTitle ? { absolute: title } : title,
    description,
    keywords: post.keywords ?? undefined,
    robots: { index: post.index !== false, follow: post.follow !== false },
    alternates: { canonical },
    openGraph: { type: "article", url: canonical, title: post.ogTitle || title, description: post.ogDescription || description, images: ogImage ? [{ url: ogImage, alt: imageAlt }] : undefined, publishedTime: post.publishedAt, modifiedTime: post.updatedAt, authors: [post.author] },
    twitter: { card: twitterImage ? "summary_large_image" : "summary", title: post.twitterTitle || post.ogTitle || title, description: post.twitterDescription || post.ogDescription || description, images: twitterImage ? [twitterImage] : undefined },
  };
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const post = await getPublishedBlogPost(slug);
  if (!post) notFound();
  const { image, imageAlt, productHref, categoryHref } = blogProductPresentation(post);
  const relatedHref = productHref || categoryHref || "/shop";
  const canonical = post.canonicalUrl || `${BRAND.url}/blog/${post.slug}`;
  const articleSchema = { "@context": "https://schema.org", "@type": "Article", headline: post.title, description: post.excerpt, image: image ? [absolute(image)] : undefined, author: { "@type": "Organization", name: post.author }, publisher: { "@type": "Organization", name: BRAND.name, logo: { "@type": "ImageObject", url: `${BRAND.url}/Logo.png` } }, datePublished: post.publishedAt || post.updatedAt, dateModified: post.updatedAt || post.publishedAt, mainEntityOfPage: canonical };
  const breadcrumbSchema = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: BRAND.url }, { "@type": "ListItem", position: 2, name: "Blog", item: `${BRAND.url}/blog` }, { "@type": "ListItem", position: 3, name: post.title, item: canonical }] };

  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([articleSchema, breadcrumbSchema]).replace(/</g, "\\u003c") }} />
    <PageHero title={post.title} description={post.excerpt} image={image} imageAlt={imageAlt} fallbackImage={image} primaryHref={relatedHref} primaryLabel={productHref ? "View Product" : categoryHref ? "View Category" : "Shop Related"} secondaryHref={productHref && categoryHref ? categoryHref : "/blog"} secondaryLabel={productHref && categoryHref ? "View Category" : "All Articles"} />
    <article className="bg-white py-16 lg:py-24"><div className="container-app max-w-4xl">
      <Link href="/blog" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-[#276070]"><ArrowLeft size={15} /> Back to journal</Link>
      <div className="mb-10 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-stone-200 py-4 text-xs text-stone-500"><span>By {post.author}</span>{post.publishedAt ? <time dateTime={post.publishedAt}>{new Date(post.publishedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</time> : null}<span>{post.category || "Textile guide"}</span></div>
      <div className="blog-article-content" dangerouslySetInnerHTML={{
        __html: post.contentFormat === "html" ? sanitizeBlogHtml(post.content) : legacyBlogToHtml(post.content),
      }} />
      <div className="mt-12 rounded-2xl bg-[#eef4f0] p-7 sm:flex sm:items-center sm:justify-between sm:gap-6"><div><h2 className="font-display text-2xl font-bold text-stone-950">Explore the textiles in this guide</h2><p className="mt-2 text-sm leading-7 text-stone-600">Shop artisan-made pieces and review the material, size, care, and delivery details.</p></div><Link href={relatedHref} className="mt-5 inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#173f4f] px-5 py-3 text-sm font-semibold text-white sm:mt-0">Shop related <ArrowRight size={15} /></Link></div>
    </div></article><CTASection />
  </>;
}
