export const BLOG_TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60 * 1000;

export function toBlogScheduleInput(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? new Date(timestamp + IST_OFFSET_MS).toISOString().slice(0, 16)
    : "";
}

export function parseBlogScheduleInput(value: string) {
  const date = new Date(`${value}:00+05:30`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : "";
}

export function blogPublicationStatus(
  post: { isPublished: boolean; publishedAt?: string | Date | null },
  now = Date.now()
): "draft" | "scheduled" | "published" {
  if (!post.isPublished) return "draft";
  return post.publishedAt && new Date(post.publishedAt).getTime() > now ? "scheduled" : "published";
}

export function publicBlogFilter(now = new Date()) {
  return { isPublished: true, $or: [{ publishedAt: null }, { publishedAt: { $lte: now } }] };
}
