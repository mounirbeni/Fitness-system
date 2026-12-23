import { getGymContext } from "@/lib/context";
import { idSchema } from "@/lib/validation";
import { getGymPhoto } from "@/server/queries/site";

/** A photo of the signed-in staff member's gym (works while the landing page is unpublished). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const [{ id }, ctx] = await Promise.all([params, getGymContext()]);
  const img = idSchema.safeParse(id).success ? await getGymPhoto(ctx.gym.id, id) : null;
  if (!img) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      // The bytes behind an id never change.
      "Cache-Control": "private, max-age=604800",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
