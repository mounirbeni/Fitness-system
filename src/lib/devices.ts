/** Parsers for what access terminals send. Pure functions: covered by tests/devices.test.ts. */
import type { EntryMethod, ZkDateFormat, ZkProtocol } from "@/db/schema/app";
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

/** ZKTeco access-control events that mean "verified, door opened". Refusals, alarms and unknown codes are ignored. */
const ZK_PASS = new Set(["0", "1", "2", "3", "14", "15", "16", "17", "18", "19"]);

/** The packed time of ZKTeco transactions: seconds since 2000 in a calendar where every month has 31 days. */
function unpackZkTime(v: string): string {
  if (!/^\d{1,10}$/.test(v)) return "";
  const s = Number(v);
  const days = Math.floor(s / 86_400);
  const two = (x: number) => String(x).padStart(2, "0");
  return `${2000 + Math.floor(days / 372)}-${two((Math.floor(days / 31) % 12) + 1)}-${two((days % 31) + 1)} ${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

/**
 * ZKTeco access-control push: one event per line, tab-separated "key=value" fields.
 * Live events (rtlog):  time=YYYY-MM-DD HH:MM:SS  pin=12  event=0  verifytype=15 …
 * Stored ones (transaction): pin=12  verified=15  eventtype=0  time_second=<packed time> …
 */
export function parseZkEvents(body: string, timeZone: string): DeviceEntry[] {
  return body.split(/\r?\n/).flatMap((line) => {
    const f = new Map(
      line
        .replace(/^\s*transaction\s+/i, "")
        .split("\t")
        .map((p) => [p.slice(0, p.indexOf("=")).trim().toLowerCase(), p.slice(p.indexOf("=") + 1).trim()] as const),
    );
    if (!ZK_PASS.has(f.get("event") ?? f.get("eventtype") ?? "")) return [];
    const stamp = f.get("time") ?? unpackZkTime(f.get("time_second") ?? "");
    return parseZkAttlog([f.get("pin") ?? "", stamp, "", f.get("verifytype") ?? f.get("verified") ?? ""].join("\t"), timeZone);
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

/* ------------------------------------------------------------------ */
/* Membership dates sent to ZKTeco terminals                            */
/* ------------------------------------------------------------------ */

/** Seconds since 2000 in a calendar where every month has 31 days (the reverse of unpackZkTime). */
function packZkTime(date: string, time: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi, s] = time.split(":").map(Number);
  return ((y - 2000) * 372 + (m - 1) * 31 + d - 1) * 86_400 + h * 3600 + mi * 60 + s;
}

/** Both dates are past: the terminal refuses. (0 would mean "no limit".) */
const CLOSED = ["2001-01-01", "2001-01-02"];

/** Commands for one member are numbered commandId × 10 + step. */
const USER = 0;
const REVOKE = 1;
const AUTHORIZE = 2;

export type ZkAccess = { member: number; commandId: number; state: string };

/** The bits of the steps that must be confirmed before a state counts as applied. */
export function zkPending(protocol: ZkProtocol, state: string): number {
  if (protocol === "att") return 1 << USER;
  return (1 << USER) | (1 << (state === "closed" ? REVOKE : AUTHORIZE));
}

/**
 * The commands that give a member the access `state` ("from:to" dates, "closed" or "open").
 * The member is only updated, never deleted: deleting them would erase their face from the terminal.
 * The name sent is the member number, because terminals prove who they are by a serial number only.
 */
export function zkAccessCommands(protocol: ZkProtocol, format: ZkDateFormat | null, { member, commandId, state }: ZkAccess): string[] {
  const line = (step: number, text: string) => `C:${commandId * 10 + step}:${text}`;
  const as = format ?? (protocol === "att" ? "datetime" : protocol === "acc" ? "seconds" : "yyyymmdd");
  const stamp = (date: string, time: string) => (as === "datetime" ? `${date} ${time}` : as === "seconds" ? packZkTime(date, time) : date.replaceAll("-", ""));
  const [from, to] = state === "closed" ? CLOSED : state.split(":");
  const [start, end] = state === "open" ? [0, 0] : [stamp(from, "00:00:00"), stamp(to, "23:59:59")];
  if (protocol === "att") {
    return [line(USER, `DATA UPDATE USERINFO ${[`PIN=${member}`, `Name=${member}`, "Pri=0", "Grp=1", `StartDatetime=${start}`, `EndDatetime=${end}`].join("\t")}`)];
  }
  const commands = [
    line(USER, `DATA UPDATE user ${[`Pin=${member}`, "Group=1", `StartTime=${start}`, `EndTime=${end}`, `Name=${member}`, "Privilege=0"].join("\t")}`),
    // Without a door authorization the terminal refuses, whatever it does with the dates.
    line(REVOKE, `DATA DELETE userauthorize Pin=${member}`),
  ];
  if (state !== "closed") commands.push(line(AUTHORIZE, `DATA UPDATE userauthorize ${[`Pin=${member}`, "AuthorizeTimezoneId=1", "AuthorizeDoorId=1"].join("\t")}`));
  return commands;
}

export type ZkResult = { commandId: number; bit: number; code: number; ok: boolean };

/** Results of commands, one per line: ID=12&Return=0&CMD=DATA. Zero or more means done. */
export function parseZkResults(body: string): ZkResult[] {
  return body.split(/\r?\n/).flatMap((line) => {
    const id = /(?:^|&)ID=(\d{1,10})(?:&|$)/i.exec(line.trim())?.[1];
    const code = /(?:^|&)Return=(-?\d{1,9})(?:&|$)/i.exec(line.trim())?.[1];
    if (!id || !code) return [];
    const step = Number(id) % 10;
    // -1: there was no authorization to remove.
    const ok = Number(code) >= 0 || (step === REVOKE && Number(code) === -1);
    return [{ commandId: Math.floor(Number(id) / 10), bit: 1 << step, code: Number(code), ok }];
  });
}

/** An access-control terminal says at registration how it writes dates (DateFmtFunOn=0: YYYYMMDD). */
export function zkAccProtocol(registration: string): ZkProtocol {
  return /(?:^|,)~?DateFmtFunOn=0(?:,|$)/i.test(registration.trim()) ? "acc_dates" : "acc";
}
