import { inTimeWindow } from "./dates";

export type SubBlock = "frozen" | "sessions_exhausted" | "outside_hours";

type Sub = {
  id: string;
  status: "active" | "frozen" | "canceled";
  accessFrom: string | null;
  accessTo: string | null;
  sessionsLimit: number | null;
  sessionsUsed: number;
};

function blockOf(s: Sub, now: string, recentSubId: string | null): SubBlock | undefined {
  if (s.status === "frozen") return "frozen";
  // Someone who just entered on this subscription is already inside: a re-scan
  // must not refuse them because that entry used the last session.
  if (s.id === recentSubId) return undefined;
  if (!inTimeWindow(now, s.accessFrom, s.accessTo)) return "outside_hours";
  if (s.sessionsLimit !== null && s.sessionsUsed >= s.sessionsLimit) return "sessions_exhausted";
  return undefined;
}

/**
 * Chooses the subscription used for an entry among those covering today: the
 * first one that opens the door, else the first one with the reason it doesn't.
 * A member with two subscriptions (e.g. gym + boxing) enters if either is valid.
 */
export function pickSubscription<S extends Sub>(subs: readonly S[], now: string, recentSubId: string | null = null): { sub: S; reason?: SubBlock } | null {
  const checked = subs.map((sub) => ({ sub, reason: blockOf(sub, now, recentSubId) }));
  return checked.find((x) => x.sub.id === recentSubId && !x.reason) ?? checked.find((x) => !x.reason) ?? checked[0] ?? null;
}
