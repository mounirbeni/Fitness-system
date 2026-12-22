"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { classBooking, client, gymClass, staffMember } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { addDays, isoWeekday } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { idSchema, isoDate, optionalActivity, requiredText } from "@/lib/validation";

const optionalId = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined));

const classSchema = z.object({
  id: optionalId.pipe(idSchema.optional()),
  name: requiredText(80),
  activity: optionalActivity,
  /** User id (Better Auth ids are not UUIDs). Checked against the team below. */
  coachId: optionalId.pipe(z.string().max(100).optional()),
  weekday: z.coerce.number().int().min(1).max(7),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "v:time"),
  durationMin: z.coerce.number().int().min(5).max(600),
  capacity: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : undefined))
    .pipe(z.number().int().min(1).max(1000).optional()),
});

export async function saveClassAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(classSchema, formData, async ({ id, ...d }) => {
    const ctx = await requireGym("classes.manage", { write: true });
    await db.transaction(async (tx) => {
      if (d.coachId) {
        const [member] = await tx
          .select({ id: staffMember.id })
          .from(staffMember)
          .where(and(eq(staffMember.gymId, ctx.gym.id), eq(staffMember.userId, d.coachId)));
        if (!member) throw new AppError("not_found");
      }
      const values = { ...d, coachId: d.coachId ?? null, capacity: d.capacity ?? null };
      const [row] = id
        ? await tx
            .update(gymClass)
            .set(values)
            .where(and(eq(gymClass.id, id), eq(gymClass.gymId, ctx.gym.id), isNull(gymClass.archivedAt)))
            .returning({ id: gymClass.id })
        : await tx
            .insert(gymClass)
            .values({ ...values, gymId: ctx.gym.id, createdBy: ctx.user.id })
            .returning({ id: gymClass.id });
      if (!row) throw new AppError("not_found");
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: id ? "class.updated" : "class.created", entityType: "class", entityId: row.id, metadata: { name: d.name } });
    });
    revalidatePath("/classes", "layout");
  });
}

/** Takes the class off the timetable. Past attendance is kept. */
export async function archiveClassAction(input: { id: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema }), input, async (d) => {
    const ctx = await requireGym("classes.manage", { write: true });
    await db.transaction(async (tx) => {
      const [row] = await tx
        .update(gymClass)
        .set({ archivedAt: new Date() })
        .where(and(eq(gymClass.id, d.id), eq(gymClass.gymId, ctx.gym.id), isNull(gymClass.archivedAt)))
        .returning({ name: gymClass.name });
      if (!row) throw new AppError("not_found");
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "class.archived", entityType: "class", entityId: d.id, metadata: { name: row.name } });
    });
    revalidatePath("/classes", "layout");
  });
}

const occurrence = z.object({ classId: idSchema, heldOn: isoDate });

/** Locks the class, so two people registering at once can't exceed the capacity. */
async function lockOccurrence(tx: Tx, gymId: string, d: z.infer<typeof occurrence>) {
  const [c] = await tx
    .select()
    .from(gymClass)
    .where(and(eq(gymClass.id, d.classId), eq(gymClass.gymId, gymId), isNull(gymClass.archivedAt)))
    .for("update");
  if (!c) throw new AppError("not_found");
  if (isoWeekday(d.heldOn) !== c.weekday) throw new AppError("class_wrong_day");
  const [{ n }] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(classBooking)
    .where(and(eq(classBooking.classId, c.id), eq(classBooking.heldOn, d.heldOn)));
  return { ...c, free: c.capacity === null ? Infinity : c.capacity - n };
}

export async function bookClassAction(input: { classId: string; heldOn: string; clientId: string }): Promise<ActionResult> {
  return runAction(occurrence.extend({ clientId: idSchema }), input, async (d) => {
    const ctx = await requireGym("classes.attend", { write: true });
    await db.transaction(async (tx) => {
      const c = await lockOccurrence(tx, ctx.gym.id, d);
      const [m] = await tx
        .select({ archivedAt: client.archivedAt })
        .from(client)
        .where(and(eq(client.id, d.clientId), eq(client.gymId, ctx.gym.id)));
      if (!m) throw new AppError("not_found");
      if (m.archivedAt) throw new AppError("client_archived");
      const added = await tx
        .insert(classBooking)
        .values({ gymId: ctx.gym.id, classId: c.id, clientId: d.clientId, heldOn: d.heldOn, recordedBy: ctx.user.id })
        .onConflictDoNothing()
        .returning({ id: classBooking.id });
      // Thrown after the insert so that adding someone already registered is never "full".
      if (added.length && c.free <= 0) throw new AppError("class_full", { capacity: c.capacity ?? 0 });
    });
    revalidatePath("/classes", "layout");
  });
}

/** Registers everyone who was on last week's list, in order, up to the capacity. */
export async function copyLastWeekAction(input: { classId: string; heldOn: string }): Promise<ActionResult<{ added: number }>> {
  return runAction(occurrence, input, async (d) => {
    const ctx = await requireGym("classes.attend", { write: true });
    const added = await db.transaction(async (tx) => {
      const c = await lockOccurrence(tx, ctx.gym.id, d);
      const res = await tx.execute(sql`
        INSERT INTO class_booking (id, gym_id, class_id, client_id, held_on, recorded_by)
        SELECT gen_random_uuid()::text, b.gym_id, b.class_id, b.client_id, ${d.heldOn}::date, ${ctx.user.id}
        FROM class_booking b JOIN client m ON m.id = b.client_id AND m.archived_at IS NULL
        WHERE b.class_id = ${c.id} AND b.held_on = ${addDays(d.heldOn, -7)}::date
          AND NOT EXISTS (SELECT 1 FROM class_booking x WHERE x.class_id = b.class_id AND x.held_on = ${d.heldOn}::date AND x.client_id = b.client_id)
        ORDER BY b.created_at, b.id
        ${c.free === Infinity ? sql`` : sql`LIMIT ${Math.max(0, c.free)}`}
        RETURNING id`);
      return res.rows.length;
    });
    revalidatePath("/classes", "layout");
    return { added };
  });
}

export async function markAttendanceAction(input: { id: string; status: "booked" | "present" | "absent" }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema, status: z.enum(["booked", "present", "absent"]) }), input, async (d) => {
    const ctx = await requireGym("classes.attend", { write: true });
    const rows = await db
      .update(classBooking)
      .set({ status: d.status, recordedBy: ctx.user.id })
      .where(and(eq(classBooking.id, d.id), eq(classBooking.gymId, ctx.gym.id)))
      .returning({ id: classBooking.id });
    if (!rows.length) throw new AppError("not_found");
    revalidatePath("/classes", "layout");
  });
}

export async function unbookClassAction(input: { id: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema }), input, async (d) => {
    const ctx = await requireGym("classes.attend", { write: true });
    const rows = await db
      .delete(classBooking)
      .where(and(eq(classBooking.id, d.id), eq(classBooking.gymId, ctx.gym.id)))
      .returning({ id: classBooking.id });
    if (!rows.length) throw new AppError("not_found");
    revalidatePath("/classes", "layout");
  });
}
