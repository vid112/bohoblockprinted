import { z } from "zod";
import { isValidStoredImage } from "@/lib/image-utils";
import { sanitizeBlogHtml } from "@/lib/blog-sanitize";

const publicUrl = z.string().max(2048).refine((value) => {
  if (!value) return true;
  try {
    return ["https:", "http:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}, "Enter a full HTTP or HTTPS canonical URL").optional();

export const blogPostSchema = z.object({
  title: z.string().trim().min(4),
  slug: z.string().optional(),
  excerpt: z.string().trim().max(320),
  content: z.string().max(250_000),
  contentFormat: z.enum(["legacy", "html"]).default("legacy"),
  featuredImage: z.string().refine((value) => !value || isValidStoredImage(value), "Invalid featured image"),
  imageAlt: z.string().trim(),
  author: z.string().min(2).default("BOHOBLOCKPRINTED"),
  category: z.string().optional(),
  tags: z.array(z.string()).default([]),
  metaTitle: z.string().max(70).optional(),
  metaDescription: z.string().max(180).optional(),
  ogImage: z.string().optional(),
  focusKeyword: z.string().trim().max(160).optional(),
  keywords: z.array(z.string().trim().max(160)).max(50).optional(),
  canonicalUrl: publicUrl,
  index: z.boolean().optional(),
  follow: z.boolean().optional(),
  ogTitle: z.string().max(120).optional(),
  ogDescription: z.string().max(300).optional(),
  twitterTitle: z.string().max(120).optional(),
  twitterDescription: z.string().max(300).optional(),
  twitterImage: z.string().optional(),
  relatedCategorySlug: z.string().optional(),
  relatedProductSlug: z.string().trim().max(240).default(""),
  isPublished: z.boolean().default(false),
  scheduledAt: z.string().datetime().optional(),
}).transform((data, context) => {
  if (data.scheduledAt && (!data.isPublished || Date.parse(data.scheduledAt) <= Date.now())) {
    context.addIssue({ code: "custom", path: ["scheduledAt"], message: "Choose a future date and time to schedule publication." });
  }
  const content = data.contentFormat === "html" ? sanitizeBlogHtml(data.content) : data.content;
  const text = data.contentFormat === "html"
    ? content.replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ")
    : content;
  if (data.isPublished || data.contentFormat === "legacy") {
    const requirements: [boolean, string, string][] = [
      [data.excerpt.length >= 20, "excerpt", "Write an excerpt of at least 20 characters."],
      [text.replace(/\s+/g, " ").trim().length >= 80, "content", "Write at least 80 characters of article text."],
      [Boolean(data.featuredImage || data.relatedProductSlug), "featuredImage", "Add a featured image or select a product before publishing."],
      [!data.featuredImage || data.imageAlt.length >= 5, "imageAlt", "Write at least 5 characters of featured image ALT text."],
    ];
    for (const [valid, field, message] of requirements) {
      if (!valid) context.addIssue({ code: "custom", path: [field], message });
    }
  }
  return { ...data, content };
});
