/** Parsers for what access terminals send. Pure functions: covered by tests/devices.test.ts. */
import type { EntryMethod } from "@/db/schema/app";
import { isIsoDate, zonedToUtc } from "./dates";

export type DeviceEntry = { member: number; at: Date; method: EntryMethod };

/** The ID enrolled on the terminal is the MBNFit member number. */
export function memberNumberOf(v: unknown): number | null {
  const s = String(v ?? "").trim();
  if (!/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

/** ZKTeco "verify" codes seen in attendance logs. Anything else is recorded as "device". */
const ZK_METHODS: Record<string, EntryMethod> = { "1": "fingerprint", "15": "face" };

/**
 * ZKTeco push (ADMS) attendance log: one entry per line, tab-separated:
 * PIN, "YYYY-MM-DD HH:MM:SS" (the terminal's local time), status, verify code…
 */
export function parseZkAttlog(body: string, timeZone: string): DeviceEntry[] {
  return body.split(/\r?\n/).flatMap((line) => {
    const [pin, stamp = "", , verify = ""] = line.split("\t");
    const member = memberNumberOf(pin);
    const [date = "", time = ""] = stamp.trim().split(" ");
    if (!member || !isIsoDate(date) || !/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time)) return [];
    return [{ member, at: zonedToUtc(date, time, timeZone), method: ZK_METHODS[verify.trim()] ?? "device" }];
  });
}

/** Hikvision access events (major 5) that mean "verified": card, fingerprint, face. Failures are ignored. */
const HIK_PASS: Record<number, EntryMethod> = { 1: "device", 38: "fingerprint", 75: "face" };

/** Hikvision HTTP listening: an AccessControllerEvent as JSON. Returns null for heartbeats and failed attempts. */
export function parseHikEvent(json: unknown, now = new Date()): DeviceEntry | null {
  if (!json || typeof json !== "object") return null;
  const e = json as { dateTime?: unknown; AccessControllerEvent?: Record<string, unknown> };
  const a = e.AccessControllerEvent;
  if (!a || typeof a !== "object" || Number(a.majorEventType) !== 5) return null;
  const method = HIK_PASS[Number(a.subEventType)];
  const member = memberNumberOf(a.employeeNoString ?? a.employeeNo);
  if (!method || !member) return null;
  const at = new Date(typeof e.dateTime === "string" ? e.dateTime : NaN);
  return { member, method, at: Number.isNaN(at.getTime()) ? now : at };
}

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const records = (v: unknown) => (Array.isArray(v) ? v : [v]).map(record).filter((r) => r !== null);

/** Dahua "open door method" codes. Anything else (card, password…) is recorded as "device". */
const DAHUA_METHODS: Record<number, EntryMethod> = { 6: "fingerprint", 15: "face" };

/** Dahua AccessControl events. The details sit in the event itself or under Data, depending on the firmware. */
export function parseDahuaEvents(json: unknown, now = new Date()): DeviceEntry[] {
  return records(record(json)?.Events).flatMap((e) => {
    const code = e.Code ?? record(e.EventBaseInfo)?.Code;
    const d = record(e.Data) ?? e;
    const member = memberNumberOf(d.UserID);
    // A missing status means the door was opened; 0 means refused.
    if (code !== "AccessControl" || !member || (d.Status !== undefined && Number(d.Status) !== 1)) return [];
    return [{ member, method: DAHUA_METHODS[Number(d.Method)] ?? "device", at: now }];
  });
}

/** Anviz CrossChex Cloud webhook: check_time is in UTC, workno is the employee ID. */
export function parseAnvizRecords(json: unknown): DeviceEntry[] {
  return records(record(json)?.records).flatMap((r) => {
    const member = memberNumberOf(record(r.employee)?.workno);
    const stamp = typeof r.check_time === "string" ? r.check_time.trim().replace(" ", "T") : "";
    const at = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/.test(stamp) ? stamp : `${stamp}Z`);
    return member && !Number.isNaN(at.getTime()) ? [{ member, method: "device" as const, at }] : [];
  });
}

/** Entry carried by the address itself (Akuvox action URL, simple controllers): ?member=12&type=Face */
export function parseQueryEntry(q: URLSearchParams, now = new Date()): DeviceEntry | null {
  const member = memberNumberOf(q.get("member"));
  const type = (q.get("type") ?? q.get("method") ?? "").toLowerCase();
  // Akuvox sends "Null" for a stranger.
  if (!member || type === "null") return null;
  return { member, method: type.includes("face") ? "face" : type.includes("finger") ? "fingerprint" : "device", at: now };
}

/** Terminals with a wrong clock or a backlog from before they were connected must not rewrite history. */
export function entryTime(at: Date, connectedAt: Date, now = new Date()): Date | null {
  if (at < connectedAt) return null;
  return at > now ? now : at;
}
