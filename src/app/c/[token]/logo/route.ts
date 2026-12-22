import { getCardMember } from "@/server/queries/public-card";
import { getGymLogo } from "@/server/queries/site";

/** Gym logo for a member's card (the gym may not have a published page). */
export async function GET(_req: Request, { params }: RouteContext<"/c/[token]/logo">) {
  const member = await getCardMember((await params).token);
  const img = member ? await getGymLogo(member.gym.id) : null;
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
