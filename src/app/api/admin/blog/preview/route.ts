import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { sanitizeBlogHtml } from "@/lib/blog-sanitize";

const previewSchema = z.object({ content: z.string().max(250_000) });

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const data = previewSchema.safeParse(await request.json().catch(() => null));
  if (!data.success) {
    return NextResponse.json({ error: "Article content is invalid or exceeds the preview limit." }, { status: 400 });
  }

  return NextResponse.json(
    { html: sanitizeBlogHtml(data.data.content) },
    { headers: { "Cache-Control": "no-store" } }
  );
}
