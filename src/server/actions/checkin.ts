"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { client } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { requireGym } from "@/lib/context";
import { escapeLike, idSchema, phoneSearchDigits } from "@/lib/validation";
import { checkInTx, type CheckInResult } from "@/server/check-in";

export type { CheckInResult };

const schema = z.union([
  z.object({ token: z.string().trim().min(10).max(200) }),
  z.object({ clientId: idSchema }),
]);

export async function checkInAction(input: { token: string } | { clientId: string }): Promise<ActionResult<CheckInResult>> {
  return runAction(schema, input, async (d) => {
    const ctx = await requireGym("checkin", { write: true });
    const where = "token" in d ? eq(client.qrToken, d.token) : eq(client.id, d.clientId);
    const result = await db.transaction((tx) => checkInTx(tx, ctx.gym, { where, method: "token" in d ? "qr" : "manual", recordedBy: ctx.user.id }));

    revalidatePath("/dashboard");
    revalidatePath("/check-in");
    return result;
  });
}

export type QuickClient = { id: string; name: string; memberNumber: number; phone: string | null; hasPhoto: boolean; photoVersion: number };

/** Fast lookup for the manual check-in search box. */
export async function searchClientsAction(input: { q: string }): Promise<ActionResult<QuickClient[]>> {
  return runAction(z.object({ q: z.string().trim().min(1).max(60) }), input, async ({ q }) => {
    const ctx = await requireGym("checkin");
    const phone = phoneSearchDigits(q);
    const number = /^#?\d{1,6}$/.test(q) ? Number(q.replace("#", "")) : null;
    const like = `%${escapeLike(q)}%`;
    const rows = await db
      .select({
        id: client.id,
        firstName: client.firstName,
        lastName: client.lastName,
        memberNumber: client.memberNumber,
        phone: client.phone,
        hasPhoto: sql<boolean>`${client.photo} IS NOT NULL`,
        photoUpdatedAt: client.photoUpdatedAt,
      })
      .from(client)
      .where(
        and(
          eq(client.gymId, ctx.gym.id),
          isNull(client.archivedAt),
          sql`(
            (${client.firstName} || ' ' || ${client.lastName}) ILIKE ${like}
            OR (${client.lastName} || ' ' || ${client.firstName}) ILIKE ${like}
            ${phone ? sql`OR ${client.phone} LIKE ${"%" + phone + "%"}` : sql``}
            ${number !== null ? sql`OR ${client.memberNumber} = ${number}` : sql``}
          )`,
        ),
      )
      // An exact member number comes first.
      .orderBy(sql`(${client.memberNumber} = ${number ?? -1}) DESC`, client.firstName, client.lastName)
      .limit(8);
    return rows.map((r) => ({
      id: r.id,
      name: `${r.firstName} ${r.lastName}`,
      memberNumber: r.memberNumber,
      phone: r.phone,
      hasPhoto: r.hasPhoto,
      photoVersion: r.photoUpdatedAt?.getTime() ?? 0,
    }));
  });
}
