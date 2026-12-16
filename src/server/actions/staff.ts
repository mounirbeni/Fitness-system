"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { staffInvitation, staffMember, STAFF_ROLES } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { ACTIVE_GYM_COOKIE, requireGym } from "@/lib/context";
import { AppError } from "@/lib/errors";
import { assignableRoles } from "@/lib/permissions";
import { requireUser } from "@/lib/session";
import { randomToken, sha256 } from "@/lib/tokens";
import { idSchema } from "@/lib/validation";

const INVITE_TTL_DAYS = 7;

const inviteSchema = z.object({
  email: z.email("v:email").trim().toLowerCase().max(254),
  role: z.enum(STAFF_ROLES),
});

/** Creates an invitation and returns the one-time link (shareable via WhatsApp). */
export async function inviteStaffAction(_: ActionResult | null, formData: FormData): Promise<ActionResult<{ link: string }>> {
  return runAction(inviteSchema, formData, async (d) => {
    const ctx = await requireGym("staff.manage", { write: true });
    if (!assignableRoles(ctx.role).includes(d.role)) throw new AppError("forbidden");
    const token = randomToken(32);
    await db.transaction(async (tx) => {
      // Only one pending invitation per email and gym.
      await tx
        .update(staffInvitation)
        .set({ status: "revoked" })
        .where(and(eq(staffInvitation.gymId, ctx.gym.id), eq(staffInvitation.email, d.email), eq(staffInvitation.status, "pending")));
      const [inv] = await tx
        .insert(staffInvitation)
        .values({
          gymId: ctx.gym.id,
          email: d.email,
          role: d.role,
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000),
          invitedBy: ctx.user.id,
        })
        .returning({ id: staffInvitation.id });
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "staff.invited",
        entityType: "staff_invitation",
        entityId: inv.id,
        metadata: { email: d.email, role: d.role },
      });
    });
    revalidatePath("/staff");
    const base = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "";
    return { link: `${base}/invite/${token}` };
  });
}

export async function revokeInvitationAction(input: { id: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema }), input, async (d) => {
    const ctx = await requireGym("staff.manage", { write: true });
    await db.transaction(async (tx) => {
      const r = await tx
        .update(staffInvitation)
        .set({ status: "revoked" })
        .where(and(eq(staffInvitation.id, d.id), eq(staffInvitation.gymId, ctx.gym.id), eq(staffInvitation.status, "pending")))
        .returning({ id: staffInvitation.id });
      if (!r.length) throw new AppError("not_found");
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "staff.invite_revoked", entityType: "staff_invitation", entityId: d.id });
    });
    revalidatePath("/staff");
  });
}

export async function acceptInvitationAction(input: { token: string }): Promise<ActionResult> {
  const res = await runAction(z.object({ token: z.string().min(20).max(100) }), input, async (d) => {
    const user = await requireUser();
    const gymId = await db.transaction(async (tx) => {
      const [inv] = await tx
        .select()
        .from(staffInvitation)
        .where(
          and(
            eq(staffInvitation.tokenHash, sha256(d.token)),
            eq(staffInvitation.status, "pending"),
            gt(staffInvitation.expiresAt, new Date()),
          ),
        )
        .for("update");
      if (!inv) throw new AppError("invite_invalid");
      // The invitation is bound to an email address: a leaked link is useless to others.
      if (inv.email.toLowerCase() !== user.email.toLowerCase()) throw new AppError("invite_email_mismatch", { email: inv.email });

      const [existing] = await tx
        .select()
        .from(staffMember)
        .where(and(eq(staffMember.gymId, inv.gymId), eq(staffMember.userId, user.id)));
      if (existing) {
        if (existing.role === "owner") throw new AppError("already_member");
        await tx.update(staffMember).set({ role: inv.role, active: true }).where(eq(staffMember.id, existing.id));
      } else {
        await tx.insert(staffMember).values({ gymId: inv.gymId, userId: user.id, role: inv.role });
      }
      await tx
        .update(staffInvitation)
        .set({ status: "accepted", acceptedBy: user.id, acceptedAt: new Date() })
        .where(eq(staffInvitation.id, inv.id));
      await audit(tx, {
        gymId: inv.gymId,
        actorId: user.id,
        action: "staff.joined",
        entityType: "staff_member",
        entityId: user.id,
        metadata: { role: inv.role, email: user.email },
      });
      return inv.gymId;
    });
    (await cookies()).set(ACTIVE_GYM_COOKIE, gymId, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 365,
    });
  });
  if (res.ok) redirect("/dashboard");
  return res;
}

const updateSchema = z.object({ id: idSchema, role: z.enum(STAFF_ROLES).optional(), active: z.boolean().optional() });

export async function updateStaffAction(input: z.input<typeof updateSchema>): Promise<ActionResult> {
  return runAction(updateSchema, input, async (d) => {
    const ctx = await requireGym("staff.manage", { write: true });
    await db.transaction(async (tx) => {
      const [m] = await tx
        .select()
        .from(staffMember)
        .where(and(eq(staffMember.id, d.id), eq(staffMember.gymId, ctx.gym.id)))
        .for("update");
      if (!m) throw new AppError("not_found");
      if (m.userId === ctx.user.id) throw new AppError("cannot_edit_self");
      // The owner can't be modified, and managers can only manage desk/coach roles.
      if (m.role === "owner" || !assignableRoles(ctx.role).includes(m.role)) throw new AppError("forbidden");
      if (d.role && !assignableRoles(ctx.role).includes(d.role)) throw new AppError("forbidden");
      await tx
        .update(staffMember)
        .set({ role: d.role ?? m.role, active: d.active ?? m.active })
        .where(eq(staffMember.id, m.id));
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: d.active === false ? "staff.deactivated" : d.active === true ? "staff.reactivated" : "staff.role_changed",
        entityType: "staff_member",
        entityId: m.id,
        severity: "warning",
        metadata: { from: m.role, to: d.role ?? m.role },
      });
    });
    revalidatePath("/staff");
  });
}
