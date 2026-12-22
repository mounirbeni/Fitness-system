import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { accessDevice, client, gym } from "@/db/schema/app";
import { isGymWritable } from "@/lib/billing-state";
import { entryTime, type DeviceEntry } from "@/lib/devices";
import { isAppError } from "@/lib/errors";
import { sha256 } from "@/lib/tokens";
import { checkInTx, type CheckInResult } from "@/server/check-in";

export type ConnectedDevice = { device: typeof accessDevice.$inferSelect; gym: typeof gym.$inferSelect; writable: boolean };

/** The terminal behind a request, found by secret or by ZKTeco serial. Null = unknown (nothing is revealed). */
export async function findDevice(by: { token: string } | { serial: string }): Promise<ConnectedDevice | null> {
  const [row] = await db
    .select({ device: accessDevice, gym })
    .from(accessDevice)
    .innerJoin(gym, eq(gym.id, accessDevice.gymId))
    .where("token" in by ? eq(accessDevice.tokenHash, sha256(by.token)) : eq(accessDevice.serial, by.serial));
  if (!row) return null;
  // Terminals poll all day: one write every few minutes is enough.
  if (!row.device.lastSeenAt || Date.now() - row.device.lastSeenAt.getTime() > 3 * 60_000) {
    await db.update(accessDevice).set({ lastSeenAt: sql`now()` }).where(eq(accessDevice.id, row.device.id));
  }
  return { ...row, writable: isGymWritable(row.gym) && row.gym.billingStatus !== "suspended" };
}

/** Records one entry reported by a terminal. Null when it is ignored (unknown member, too old). */
export async function recordDeviceEntry({ device, gym: g }: ConnectedDevice, e: DeviceEntry): Promise<CheckInResult | null> {
  const at = entryTime(e.at, device.createdAt);
  if (!at) return null;
  try {
    return await db.transaction((tx) => checkInTx(tx, g, { where: eq(client.memberNumber, e.member), method: e.method, at, deviceId: device.id }));
  } catch (err) {
    if (isAppError(err) && err.code === "member_not_found") return null;
    throw err;
  }
}

export async function hasDevices(gymId: string): Promise<boolean> {
  const rows = await db.select({ id: accessDevice.id }).from(accessDevice).where(eq(accessDevice.gymId, gymId)).limit(1);
  return rows.length > 0;
}
