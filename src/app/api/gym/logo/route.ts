import { getGymContext } from "@/lib/context";
import { getGymLogo } from "@/server/queries/site";

/** The signed-in staff member's gym logo (works while the landing page is unpublished). */
export async function GET() {
  const ctx = await getGymContext();
  const img = await getGymLogo(ctx.gym.id);
  if (!img) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
