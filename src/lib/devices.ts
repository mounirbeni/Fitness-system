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

/** Terminals with a wrong clock or a backlog from before they were connected must not rewrite history. */
export function entryTime(at: Date, connectedAt: Date, now = new Date()): Date | null {
  if (at < connectedAt) return null;
  return at > now ? now : at;
}
