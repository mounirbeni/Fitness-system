import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { client } from "@/db/schema/app";
import { getGymContext } from "@/lib/context";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Member photos are private: only staff of the same gym can load them. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const ctx = await getGymContext();
  const [row] = await db
    .select({ photo: client.photo, mime: client.photoMime })
    .from(client)
    .where(and(eq(client.id, id), eq(client.gymId, ctx.gym.id)));
  if (!row?.photo || !row.mime) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(row.photo), {
    headers: {
      "Content-Type": row.mime,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
