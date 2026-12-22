import type { StaffRole } from "@/db/schema/app";

const ALL: StaffRole[] = ["owner", "manager", "receptionist", "coach"];
const DESK: StaffRole[] = ["owner", "manager", "receptionist"];
const MGMT: StaffRole[] = ["owner", "manager"];

/**
 * Single source of truth for what each staff role can do.
 * Checked on the server in every action; the UI only uses it to hide controls.
 */
export const PERMISSIONS = {
  "dashboard.finance": MGMT,
  "clients.read": ALL,
  "clients.write": DESK,
  "clients.archive": MGMT,
  /** Bulk import: creates members with subscriptions already paid elsewhere. */
  "clients.import": MGMT,
  "leads.manage": DESK,
  "plans.read": ALL,
  "plans.write": MGMT,
  "subscriptions.sell": DESK,
  /** Discounts, freeze, cancel — sensitive (anti-fraud). */
  "subscriptions.manage": MGMT,
  "payments.create": DESK,
  "payments.void": MGMT,
  "payments.readAll": MGMT,
  "cash.use": DESK,
  "cash.readAll": MGMT,
  checkin: ALL,
  "staff.read": MGMT,
  "staff.manage": MGMT,
  "audit.read": ["owner"],
  "settings.manage": ["owner"],
  "billing.manage": ["owner"],
  "expenses.manage": MGMT,
  /** Timetable is visible to everyone; coaches register members and take attendance. */
  "classes.attend": ALL,
  "classes.manage": MGMT,
  "shop.sell": DESK,
  "shop.manage": MGMT,
  "support.use": MGMT,
  /** Download members, payments and expenses as CSV. */
  "data.export": MGMT,
} as const satisfies Record<string, readonly StaffRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: StaffRole, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly StaffRole[]).includes(role);
}

/** Which roles a given role may invite / assign. */
export function assignableRoles(role: StaffRole): StaffRole[] {
  if (role === "owner") return ["manager", "receptionist", "coach"];
  if (role === "manager") return ["receptionist", "coach"];
  return [];
}
