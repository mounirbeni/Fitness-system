import { addDays } from "./dates";

export type CardSub = { startDate: string; endDate: string; status: "active" | "frozen" | "canceled" };

export type CardValidity = {
  /** active: covered today · frozen: current one is frozen · upcoming: starts later · expired: lapsed · none: never subscribed */
  state: "active" | "frozen" | "upcoming" | "expired" | "none";
  /** Start of the subscription period in force (the last renewal). */
  renewedOn: string | null;
  /** Last covered day, following renewals already sold back-to-back. */
  validThru: string | null;
};

/**
 * Dates printed on a member card, derived from the member's subscriptions —
 * so the card follows every renewal on its own, with nothing stored on the card.
 */
export function cardValidity(subs: readonly CardSub[], today: string): CardValidity {
  const live = subs.filter((s) => s.status !== "canceled").sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0));
  if (live.length === 0) return { state: "none", renewedOn: null, validThru: null };

  const covering = live.filter((s) => s.startDate <= today && s.endDate >= today);
  const anchor = covering.find((s) => s.status === "active") ?? covering[0] ?? live.find((s) => s.startDate > today);
  if (!anchor) {
    const last = live.reduce((a, b) => (b.endDate > a.endDate ? b : a));
    return { state: "expired", renewedOn: last.startDate, validThru: last.endDate };
  }

  // Extend through renewals that start no later than the day after coverage ends.
  let end = anchor.endDate;
  for (const s of live) {
    if (s.startDate > anchor.startDate && s.startDate <= addDays(end, 1) && s.endDate > end) end = s.endDate;
  }
  const state = anchor.startDate > today ? "upcoming" : anchor.status === "frozen" ? "frozen" : "active";
  return { state, renewedOn: anchor.startDate, validThru: end };
}

/** Member number shown like a bank-card number: 8 digits in two groups ("0000 0042"). */
export function cardNumber(memberNumber: number): string {
  const d = String(Math.max(0, Math.trunc(memberNumber))).padStart(8, "0");
  return d.replace(/(\d{4})(?=\d)/g, "$1 ");
}
