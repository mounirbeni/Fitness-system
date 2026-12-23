import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { gym, staffMember, type StaffRole } from "@/db/schema/app";
import { requireUser } from "./session";
import type { Permission } from "./permissions";
import { effectiveGym, gymCan } from "./premium";
import { AppError } from "./errors";
import { isGymWritable } from "./billing-state";

export const ACTIVE_GYM_COOKIE = "active_gym";
export { isGymWritable, PAST_DUE_GRACE_DAYS } from "./billing-state";

export type Gym = typeof gym.$inferSelect;

export type GymContext = {
  user: Awaited<ReturnType<typeof requireUser>>;
  gym: Gym;
  role: StaffRole;
  can: (p: Permission) => boolean;
  writable: boolean;
};

/** All gyms the current user works in. */
export const getMyGyms = cache(async (userId: string) => {
  return db
    .select({ gym, role: staffMember.role })
    .from(staffMember)
    .innerJoin(gym, eq(gym.id, staffMember.gymId))
    .where(and(eq(staffMember.userId, userId), eq(staffMember.active, true)))
    .orderBy(asc(staffMember.createdAt));
});

/**
 * Resolves the active gym for the signed-in user. Redirects to sign-in or
 * onboarding when needed. The gym id ALWAYS comes from here — never from input.
 */
export const getGymContext = cache(async (): Promise<GymContext> => {
  const user = await requireUser();
  const memberships = await getMyGyms(user.id);
  if (memberships.length === 0) redirect("/onboarding");

  const wanted = (await cookies()).get(ACTIVE_GYM_COOKIE)?.value;
  const current = memberships.find((m) => m.gym.id === wanted) ?? memberships[0];
  const role = current.role;
  const g = effectiveGym(current.gym);
  return {
    user,
    gym: g,
    role,
    can: (p: Permission) => gymCan(g, role, p),
    writable: isGymWritable(g) && g.billingStatus !== "suspended",
  };
});

/** For server actions: resolve context and enforce a permission (+ write access). */
export async function requireGym(permission?: Permission, opts: { write?: boolean } = {}) {
  const ctx = await getGymContext();
  if (permission && !ctx.can(permission)) throw new AppError("forbidden");
  if (opts.write && !ctx.writable) throw new AppError("read_only");
  return ctx;
}

/** For pages: enforce a permission or bounce to the dashboard. */
export async function requirePagePermission(permission: Permission) {
  const ctx = await getGymContext();
  if (!ctx.can(permission)) redirect("/dashboard");
  return ctx;
}
