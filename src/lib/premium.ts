import type { gym, StaffRole } from "@/db/schema/app";
import { can, type Permission } from "./permissions";

type Gym = typeof gym.$inferSelect;

/** Screens and actions that only exist for premium gyms. */
const PREMIUM_PERMISSIONS: readonly Permission[] = ["leads.manage", "clients.import"];

export const gymCan = (g: Pick<Gym, "premium">, role: StaffRole, p: Permission) => (g.premium || !PREMIUM_PERMISSIONS.includes(p)) && can(role, p);

/**
 * The gym as the app must treat it: without premium, the settings of the premium features read as
 * switched off (no booking page, no automatic emails, no invoices). What is stored is kept.
 */
export const effectiveGym = <G extends Pick<Gym, "premium" | "memberBooking" | "autoReminders" | "ice">>(g: G): G =>
  g.premium ? g : { ...g, memberBooking: false, autoReminders: false, ice: null };
