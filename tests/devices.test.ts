import { describe, expect, it } from "vitest";
import { entryTime, memberNumberOf, parseHikEvent, parseZkAttlog } from "@/lib/devices";

const TZ = "Africa/Casablanca";
const now = new Date("2026-06-15T12:00:00Z");

describe("member number", () => {
  it("accepts the member number, with or without leading zeros", () => {
    expect(memberNumberOf("12")).toBe(12);
    expect(memberNumberOf(" 00012 ")).toBe(12);
    expect(memberNumberOf(7)).toBe(7);
  });
  it("rejects anything else", () => {
    for (const v of ["", "0", "-3", "1.5", "abc", "12 OR 1=1", null, undefined, {}, "9999999999"]) expect(memberNumberOf(v)).toBeNull();
  });
});

describe("ZKTeco attendance log", () => {
  it("reads several lines and converts the terminal's local time", () => {
    const r = parseZkAttlog("12\t2026-06-15 18:30:05\t0\t15\t0\t0\r\n7\t2026-06-15 18:31:00\t0\t1\t\t\n8\t2026-06-15 18:32:00\t0\t4\n", TZ);
    expect(r.map((e) => [e.member, e.method])).toEqual([[12, "face"], [7, "fingerprint"], [8, "device"]]);
    // Same wall-clock time when shown again in the gym's zone.
    expect(r[0].at.toLocaleString("sv-SE", { timeZone: TZ })).toBe("2026-06-15 18:30:05");
  });
  it("skips broken lines without losing the others", () => {
    expect(parseZkAttlog("\ngarbage\n0\t2026-06-15 10:00:00\n5\t2026-13-40 10:00:00\n5\t2026-06-15 25:00:00\n5\t2026-06-15 10:00:00", TZ)).toHaveLength(1);
  });
});

describe("Hikvision event", () => {
  const event = (sub: number, extra = {}) => ({
    dateTime: "2026-06-15T13:00:00+01:00",
    eventType: "AccessControllerEvent",
    AccessControllerEvent: { majorEventType: 5, subEventType: sub, employeeNoString: "12", ...extra },
  });
  it("records a recognised face or fingerprint", () => {
    expect(parseHikEvent(event(75), now)).toEqual({ member: 12, method: "face", at: now });
    expect(parseHikEvent(event(38), now)?.method).toBe("fingerprint");
  });
  it("ignores failed attempts, heartbeats and strangers", () => {
    expect(parseHikEvent(event(76), now)).toBeNull();
    expect(parseHikEvent(event(75, { employeeNoString: "" }), now)).toBeNull();
    expect(parseHikEvent({ eventType: "heartBeat" }, now)).toBeNull();
    expect(parseHikEvent(null, now)).toBeNull();
    expect(parseHikEvent({ AccessControllerEvent: "x" }, now)).toBeNull();
  });
  it("falls back to the time of reception", () => {
    expect(parseHikEvent({ ...event(75), dateTime: "nope" }, now)?.at).toEqual(now);
  });
});

describe("entry time", () => {
  const connected = new Date("2026-06-01T00:00:00Z");
  it("ignores the backlog from before the connection", () => {
    expect(entryTime(new Date("2026-05-31T23:59:59Z"), connected, now)).toBeNull();
  });
  it("never records an entry in the future", () => {
    expect(entryTime(new Date("2030-01-01T00:00:00Z"), connected, now)).toEqual(now);
    const past = new Date("2026-06-10T08:00:00Z");
    expect(entryTime(past, connected, now)).toEqual(past);
  });
});
