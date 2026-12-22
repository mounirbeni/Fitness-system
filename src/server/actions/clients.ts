"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { client, lead, PAYMENT_METHODS } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { nextCounter } from "@/lib/counters";
import { todayIn } from "@/lib/dates";
import { decodePhoto } from "@/lib/photo";
import { randomToken } from "@/lib/tokens";
import {
  idSchema,
  money,
  optionalEmail,
  optionalIsoDate,
  optionalPhone,
  optionalText,
  requiredText,
} from "@/lib/validation";
import { getClientForUpdate, sellSubscriptionTx } from "../domain";

const clientFields = {
  firstName: requiredText(60),
  lastName: requiredText(60),
  gender: z
    .enum(["male", "female", ""])
    .optional()
    .transform((v) => (v ? v : undefined)),
  phone: optionalPhone,
  email: optionalEmail,
  birthDate: optionalIsoDate,
  nationalId: optionalText(20),
  address: optionalText(200),
  emergencyName: optionalText(80),
  emergencyPhone: optionalPhone,
  medicalNotes: optionalText(1000),
  notes: optionalText(1000),
};

const createSchema = z.object({
  ...clientFields,
  photo: z.string().max(600_000).optional(),
  // Optional: sell a first subscription in the same step.
  planId: z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(idSchema.optional()),
  startDate: optionalIsoDate,
  discount: money({ emptyAsZero: true }).optional().default(0),
  amountPaid: money({ emptyAsZero: true }).optional().default(0),
  method: z.enum(PAYMENT_METHODS).default("cash"),
  /** Prospect this member comes from. */
  leadId: z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(idSchema.optional()),
});

export async function createClientAction(_: ActionResult | null, formData: FormData): Promise<ActionResult<{ id: string }>> {
  return runAction(createSchema, formData, async (d) => {
    const ctx = await requireGym("clients.write", { write: true });
    if (d.planId) await requireGym("subscriptions.sell");
    const photo = d.photo ? decodePhoto(d.photo) : null;

    const id = await db.transaction(async (tx) => {
      const memberNumber = await nextCounter(tx, ctx.gym.id, "member");
      const [row] = await tx
        .insert(client)
        .values({
          gymId: ctx.gym.id,
          memberNumber,
          firstName: d.firstName,
          lastName: d.lastName,
          gender: d.gender,
          phone: d.phone,
          email: d.email,
          birthDate: d.birthDate,
          nationalId: d.nationalId,
          address: d.address,
          emergencyName: d.emergencyName,
          emergencyPhone: d.emergencyPhone,
          medicalNotes: d.medicalNotes,
          notes: d.notes,
          photo: photo?.data,
          photoMime: photo?.mime,
          photoUpdatedAt: photo ? new Date() : undefined,
          qrToken: randomToken(24),
          createdBy: ctx.user.id,
        })
        .returning({ id: client.id });
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "client.created",
        entityType: "client",
        entityId: row.id,
        metadata: { name: `${d.firstName} ${d.lastName}`, memberNumber },
      });
      if (d.leadId) {
        await tx
          .update(lead)
          .set({ clientId: row.id, status: "won" })
          .where(and(eq(lead.id, d.leadId), eq(lead.gymId, ctx.gym.id), isNull(lead.clientId)));
        revalidatePath("/prospects");
      }
      if (d.planId) {
        await sellSubscriptionTx(tx, ctx, {
          clientId: row.id,
          planId: d.planId,
          startDate: d.startDate ?? todayIn(ctx.gym.timezone),
          discount: d.discount,
          amountPaid: d.amountPaid,
          method: d.method,
        });
      }
      return row.id;
    });
    revalidatePath("/members");
    revalidatePath("/dashboard");
    return { id };
  });
}

const updateSchema = z.object({ id: idSchema, ...clientFields });

export async function updateClientAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(updateSchema, formData, async ({ id, ...d }) => {
    const ctx = await requireGym("clients.write", { write: true });
    await db.transaction(async (tx) => {
      await getClientForUpdate(tx, ctx.gym.id, id);
      await tx
        .update(client)
        .set({
          firstName: d.firstName,
          lastName: d.lastName,
          gender: d.gender ?? null,
          phone: d.phone ?? null,
          email: d.email ?? null,
          birthDate: d.birthDate ?? null,
          nationalId: d.nationalId ?? null,
          address: d.address ?? null,
          emergencyName: d.emergencyName ?? null,
          emergencyPhone: d.emergencyPhone ?? null,
          medicalNotes: d.medicalNotes ?? null,
          notes: d.notes ?? null,
        })
        .where(and(eq(client.id, id), eq(client.gymId, ctx.gym.id)));
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "client.updated", entityType: "client", entityId: id });
    });
    revalidatePath(`/members/${id}`);
  });
}

const photoSchema = z.object({ id: idSchema, photo: z.string().min(1).max(600_000) });

export async function updateClientPhotoAction(input: { id: string; photo: string }): Promise<ActionResult> {
  return runAction(photoSchema, input, async (d) => {
    const ctx = await requireGym("clients.write", { write: true });
    const photo = decodePhoto(d.photo);
    await db.transaction(async (tx) => {
      await getClientForUpdate(tx, ctx.gym.id, d.id);
      await tx
        .update(client)
        .set({ photo: photo.data, photoMime: photo.mime, photoUpdatedAt: new Date() })
        .where(and(eq(client.id, d.id), eq(client.gymId, ctx.gym.id)));
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "client.photo_updated", entityType: "client", entityId: d.id });
    });
    revalidatePath(`/members/${d.id}`);
  });
}

const idOnly = z.object({ id: idSchema });

export async function setClientArchivedAction(input: { id: string; archived: boolean }): Promise<ActionResult> {
  return runAction(idOnly.extend({ archived: z.boolean() }), input, async (d) => {
    const ctx = await requireGym("clients.archive", { write: true });
    await db.transaction(async (tx) => {
      await getClientForUpdate(tx, ctx.gym.id, d.id);
      await tx
        .update(client)
        .set({ archivedAt: d.archived ? new Date() : null })
        .where(and(eq(client.id, d.id), eq(client.gymId, ctx.gym.id)));
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: d.archived ? "client.archived" : "client.restored",
        entityType: "client",
        entityId: d.id,
        severity: d.archived ? "warning" : "info",
      });
    });
    revalidatePath("/members");
    revalidatePath(`/members/${d.id}`);
  });
}

/** Issues a new QR code (e.g. lost card). The old one stops working immediately. */
export async function regenerateQrAction(input: { id: string }): Promise<ActionResult> {
  return runAction(idOnly, input, async (d) => {
    const ctx = await requireGym("clients.write", { write: true });
    await db.transaction(async (tx) => {
      await getClientForUpdate(tx, ctx.gym.id, d.id);
      await tx
        .update(client)
        .set({ qrToken: randomToken(24) })
        .where(and(eq(client.id, d.id), eq(client.gymId, ctx.gym.id)));
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "client.qr_regenerated",
        entityType: "client",
        entityId: d.id,
        severity: "warning",
      });
    });
    revalidatePath(`/members/${d.id}`);
  });
}
