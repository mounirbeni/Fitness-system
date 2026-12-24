"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accessDevice, deviceAccess, DEVICE_KINDS, ZK_DATE_FORMATS, type DeviceKind } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { AppError } from "@/lib/errors";
import { appUrl } from "@/lib/auth";
import { randomToken, sha256 } from "@/lib/tokens";
import { idSchema, requiredText } from "@/lib/validation";

const MAX_DEVICES = 20;

const schema = z
  .object({
    name: requiredText(60),
    kind: z.enum(DEVICE_KINDS),
    serial: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : undefined)),
  })
  .refine((d) => d.kind !== "zkteco" || /^[\w-]{4,40}$/.test(d.serial ?? ""), { message: "v:invalid", path: ["serial"] });

/** The address holds the secret; only its hash is stored, so it is returned once. */
const address = (kind: DeviceKind, token: string) => {
  if (kind === "kiosk") return `${appUrl}/kiosk/${token}`;
  // Akuvox replaces the $variables before opening the address.
  return `${appUrl}/api/access/${token}${kind === "akuvox" ? "?member=$userid&type=$unlocktype" : ""}`;
};

/** `url` is null for ZKTeco: those terminals identify themselves by serial number. */
export async function addDeviceAction(_: ActionResult<{ url: string | null }> | null, formData: FormData): Promise<ActionResult<{ url: string | null }>> {
  return runAction(schema, formData, async (d) => {
    const ctx = await requireGym("settings.manage", { write: true });
    const token = d.kind === "zkteco" ? null : randomToken();
    await db.transaction(async (tx) => {
      const [{ n }] = await tx.select({ n: count() }).from(accessDevice).where(eq(accessDevice.gymId, ctx.gym.id));
      if (n >= MAX_DEVICES) throw new AppError("device_limit");
      const [row] = await tx
        .insert(accessDevice)
        .values({
          gymId: ctx.gym.id,
          name: d.name,
          kind: d.kind,
          serial: d.kind === "zkteco" ? d.serial : null,
          tokenHash: token ? sha256(token) : null,
          createdBy: ctx.user.id,
        })
        .onConflictDoNothing()
        .returning({ id: accessDevice.id });
      if (!row) throw new AppError("device_serial_taken");
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "device.added", entityType: "device", entityId: row.id, severity: "warning", metadata: { name: d.name } });
    });
    revalidatePath("/devices");
    return { url: token ? address(d.kind, token) : null };
  });
}

export async function rotateDeviceAction(input: { id: string }): Promise<ActionResult<{ url: string }>> {
  return runAction(z.object({ id: idSchema }), input, async (d) => {
    const ctx = await requireGym("settings.manage", { write: true });
    const token = randomToken();
    const kind = await db.transaction(async (tx) => {
      const [row] = await tx
        .select({ name: accessDevice.name, kind: accessDevice.kind })
        .from(accessDevice)
        .where(and(eq(accessDevice.id, d.id), eq(accessDevice.gymId, ctx.gym.id)))
        .for("update");
      if (!row || row.kind === "zkteco") throw new AppError("not_found");
      await tx.update(accessDevice).set({ tokenHash: sha256(token) }).where(eq(accessDevice.id, d.id));
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "device.token_rotated", entityType: "device", entityId: d.id, severity: "warning", metadata: { name: row.name } });
      return row.kind;
    });
    return { url: address(kind, token) };
  });
}

export async function removeDeviceAction(input: { id: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema }), input, async (d) => {
    const ctx = await requireGym("settings.manage", { write: true });
    await db.transaction(async (tx) => {
      const [row] = await tx
        .delete(accessDevice)
        .where(and(eq(accessDevice.id, d.id), eq(accessDevice.gymId, ctx.gym.id)))
        .returning({ name: accessDevice.name });
      if (!row) throw new AppError("not_found");
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "device.removed", entityType: "device", entityId: d.id, severity: "warning", metadata: { name: row.name } });
    });
    revalidatePath("/devices");
  });
}

const accessSchema = z.object({
  id: idSchema,
  on: z.enum(["1", "0"]).transform((v) => v === "1"),
  dateFormat: z.enum(["auto", ...ZK_DATE_FORMATS]).transform((v) => (v === "auto" ? null : v)),
});

/** ZKTeco only: whether the terminal is told who has a valid membership (see server/device-access.ts). */
export async function setDeviceAccessAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(accessSchema, formData, async (d) => {
    const ctx = await requireGym("settings.manage", { write: true });
    await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(accessDevice)
        .where(and(eq(accessDevice.id, d.id), eq(accessDevice.gymId, ctx.gym.id)))
        .for("update");
      if (!row || row.kind !== "zkteco") throw new AppError("not_found");
      await tx.update(accessDevice).set({ accessSync: d.on, dateFormat: d.dateFormat }).where(eq(accessDevice.id, d.id));
      // Turned on, or saved again: every member is sent anew. Turned off: the rows say whom to release.
      if (d.on) await tx.delete(deviceAccess).where(eq(deviceAccess.deviceId, d.id));
      if (d.on !== row.accessSync) {
        await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: d.on ? "device.access_on" : "device.access_off", entityType: "device", entityId: d.id, severity: "warning", metadata: { name: row.name } });
      }
    });
    revalidatePath("/devices");
  });
}
