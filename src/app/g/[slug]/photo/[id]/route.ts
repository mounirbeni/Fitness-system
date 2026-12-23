import { getPublicPhoto } from "@/server/queries/site";
import { SLUG_RE } from "@/lib/site";
import { idSchema } from "@/lib/validation";

/** A photo of a published landing page. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  if (slug.length > 60 || !SLUG_RE.test(slug) || !idSchema.safeParse(id).success) return new Response(null, { status: 404 });
  const img = await getPublicPhoto(slug, id);
  if (!img) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      // The bytes behind an id never change.
      "Cache-Control": "public, max-age=604800",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
