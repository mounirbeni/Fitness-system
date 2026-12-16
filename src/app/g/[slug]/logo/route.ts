import { getPublicLogo } from "@/server/queries/site";
import { SLUG_RE } from "@/lib/site";

/** Public logo of a published landing page. The URL carries a version (?v=) so it can be cached. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug.length > 60 || !SLUG_RE.test(slug)) return new Response(null, { status: 404 });
  const img = await getPublicLogo(slug);
  if (!img) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
