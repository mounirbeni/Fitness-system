import type { ActivityId } from "./activities";

/** Members book from today up to six days ahead: one occurrence of each class. */
export const BOOKING_DAYS = 7;

export type BookingSub = {
  status: "active" | "frozen" | "canceled";
  startDate: string;
  endDate: string;
  sessionsLimit: number | null;
  sessionsUsed: number;
  /** Activity of the plan sold. null = access to everything (or the plan no longer exists). */
  activity: ActivityId | null;
};

/** Whether a member's subscriptions let them book a class on that day. */
export function mayBook(subs: readonly BookingSub[], heldOn: string, activity: ActivityId | null): boolean {
  return subs.some(
    (s) =>
      s.status === "active" &&
      s.startDate <= heldOn &&
      s.endDate >= heldOn &&
      (s.sessionsLimit === null || s.sessionsUsed < s.sessionsLimit) &&
      (!s.activity || !activity || s.activity === activity),
  );
}

/** A class can be booked or cancelled until it starts. */
export const isUpcoming = (c: { heldOn: string; startTime: string }, today: string, now: string) => c.heldOn > today || (c.heldOn === today && c.startTime > now);

/** Which automatic email a subscription is due for, from the days left (negative once over). */
export function reminderKind(daysLeft: number): "soon" | "expired" | null {
  if (daysLeft >= 0 && daysLeft <= 3) return "soon";
  if (daysLeft < 0 && daysLeft >= -3) return "expired";
  return null;
}
