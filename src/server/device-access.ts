import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { accessDevice, deviceAccess, type ZkProtocol } from "@/db/schema/app";
import { todayIn } from "@/lib/dates";
import { zkAccessCommands, zkPending, type ZkResult } from "@/lib/devices";
import { DUPLICATE_WINDOW_MIN } from "@/server/check-in";
import type { ConnectedDevice } from "@/server/devices";

/** Members per answer. The rest follows when the terminal asks again. */
const BATCH = 100;

/** Remembers how the terminal talks; written only when it changes. */
export async function learnProtocol({ device }: ConnectedDevice, protocol: ZkProtocol) {
  if (device.protocol !== protocol) await db.update(accessDevice).set({ protocol }).where(eq(accessDevice.id, device.id));
}

/**
 * The commands a terminal still needs so that it lets in exactly the members with a valid membership.
 * Computed when it asks (about every minute), so a sale, a renewal, a pause or a cancellation needs no
 * trigger elsewhere. The dates stay in the terminal: an expiry works without internet.
 *
 * Same rules as checkInTx, except access hours, which these dates cannot express.
 */
export async function accessCommands({ device, gym, writable }: ConnectedDevice): Promise<string[]> {
  const { protocol } = device;
  if (!writable || !protocol) return [];
  if (!device.accessSync) {
    // Turned off: members already restricted are released.
    const [left] = await db
      .select({ id: deviceAccess.clientId })
      .from(deviceAccess)
      .where(and(eq(deviceAccess.deviceId, device.id), sql`${deviceAccess.applied} IS DISTINCT FROM 'open'`))
      .limit(1);
    if (!left) return [];
  }
  const today = todayIn(gym.timezone);

  return db.transaction(async (tx) => {
    // One answer at a time per terminal.
    const [d] = await tx.select({ seq: accessDevice.commandSeq }).from(accessDevice).where(eq(accessDevice.id, device.id)).for("update");
    if (!d) return [];
    const { rows } = await tx.execute<{ id: string; member: number; state: string; again: boolean }>(sql`
      WITH valid AS (
        SELECT s.client_id, s.start_date, s.end_date,
          CASE WHEN s.start_date <= max(s.end_date) OVER (
            PARTITION BY s.client_id ORDER BY s.start_date, s.end_date ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
          ) + 1 THEN 0 ELSE 1 END AS gap
        FROM subscription s
        WHERE s.gym_id = ${gym.id} AND s.status = 'active' AND s.end_date >= ${today}
          AND (s.sessions_limit IS NULL OR s.sessions_used < s.sessions_limit OR EXISTS (
            -- The last session was just used: the member is still inside.
            SELECT 1 FROM attendance a
            WHERE a.client_id = s.client_id AND a.subscription_id = s.id AND a.granted
              AND a.checked_in_at > now() - make_interval(mins => ${DUPLICATE_WINDOW_MIN})
          ))
      ), runs AS (
        SELECT *, sum(gap) OVER (PARTITION BY client_id ORDER BY start_date, end_date ROWS UNBOUNDED PRECEDING) AS run FROM valid
      ), dates AS (
        SELECT client_id, min(start_date) || ':' || max(end_date) AS state FROM runs WHERE run = 1 GROUP BY client_id
      ), wanted AS (
        SELECT c.id, c.member_number AS member, da.sent, da.applied, da.sent_at, da.attempts,
          CASE WHEN NOT ${device.accessSync}::boolean THEN 'open'
               WHEN c.archived_at IS NOT NULL THEN 'closed'
               ELSE coalesce(w.state, 'closed') END AS state
        FROM client c
        LEFT JOIN dates w ON w.client_id = c.id
        LEFT JOIN device_access da ON da.client_id = c.id AND da.device_id = ${device.id}
        WHERE c.gym_id = ${gym.id} AND (${device.accessSync}::boolean OR da.device_id IS NOT NULL)
      )
      SELECT id, member, state, coalesce(sent = state, false) AS again
      FROM wanted
      WHERE sent IS DISTINCT FROM state
         -- Not confirmed yet: asked again after 2 minutes, then less and less often.
         OR (applied IS DISTINCT FROM state AND sent_at < now() - interval '1 minute' * least(2 * power(2, attempts), 360))
      ORDER BY (sent = state) NULLS FIRST, (sent IS NULL), (state = 'closed'), member
      LIMIT ${BATCH}`);
    if (rows.length === 0) return [];

    await tx.update(accessDevice).set({ commandSeq: d.seq + rows.length }).where(eq(accessDevice.id, device.id));
    const list = rows.map((r, i) => ({ ...r, commandId: d.seq + 1 + i }));
    await tx
      .insert(deviceAccess)
      .values(
        list.map((r) => ({ deviceId: device.id, clientId: r.id, gymId: gym.id, sent: r.state, commandId: r.commandId, pending: zkPending(protocol, r.state), sentAt: sql`now()` })),
      )
      .onConflictDoUpdate({
        target: [deviceAccess.deviceId, deviceAccess.clientId],
        set: {
          sent: sql`excluded.sent`,
          commandId: sql`excluded.command_id`,
          pending: sql`excluded.pending`,
          sentAt: sql`excluded.sent_at`,
          attempts: sql`CASE WHEN ${deviceAccess.sent} = excluded.sent THEN least(${deviceAccess.attempts} + 1, 10) ELSE 0 END`,
          returnCode: sql`CASE WHEN ${deviceAccess.sent} = excluded.sent THEN ${deviceAccess.returnCode} END`,
        },
      });
    return list.flatMap((r) => zkAccessCommands(protocol, device.dateFormat, r));
  });
}

/** Only what the terminal confirms counts as applied. Results of older commands no longer match and are ignored. */
export async function recordResults({ device }: ConnectedDevice, results: ZkResult[]) {
  for (const r of results.slice(0, BATCH * 3)) {
    // A step that isn't awaited (clearing an authorization before writing it again) decides nothing.
    const awaited = and(eq(deviceAccess.deviceId, device.id), eq(deviceAccess.commandId, r.commandId), sql`${deviceAccess.pending} & ${r.bit}::int <> 0`);
    if (!r.ok) {
      await db.update(deviceAccess).set({ returnCode: r.code }).where(awaited);
      continue;
    }
    const left = sql`${deviceAccess.pending} & ~${r.bit}::int`;
    await db
      .update(deviceAccess)
      .set({
        pending: left,
        applied: sql`CASE WHEN ${left} = 0 THEN ${deviceAccess.sent} ELSE ${deviceAccess.applied} END`,
        returnCode: sql`CASE WHEN ${left} = 0 THEN NULL ELSE ${deviceAccess.returnCode} END`,
      })
      .where(awaited);
  }
}
