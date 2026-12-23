import { describe, expect, it } from "vitest";
import { findModels, MODEL_GROUPS } from "@/lib/device-models";
import { entryTime, memberNumberOf, parseAnvizRecords, parseDahuaEvents, parseHikEvent, parseQueryEntry, parseZkAttlog, parseZkEvents } from "@/lib/devices";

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

describe("ZKTeco access-control events", () => {
  const local = (d: Date) => d.toLocaleString("sv-SE", { timeZone: TZ });
  const live = (pin: string, event: number, verify = 15) => `time=2026-06-15 18:30:05\tpin=${pin}\tcardno=0\teventaddr=1\tevent=${event}\tinoutstatus=0\tverifytype=${verify}\tindex=21`;
  it("reads live events in the terminal's local time", () => {
    const r = parseZkEvents([live("12", 0), live("7", 14, 1), live("8", 0, 4)].join("\r\n"), TZ);
    expect(r.map((e) => [e.member, e.method, local(e.at)])).toEqual([[12, "face", "2026-06-15 18:30:05"], [7, "fingerprint", "2026-06-15 18:30:05"], [8, "device", "2026-06-15 18:30:05"]]);
  });
  it("reads stored transactions with their packed time", () => {
    const packed = ((26 * 12 + 5) * 31 + 14) * 86_400 + 18 * 3600 + 30 * 60 + 5;
    const r = parseZkEvents(`transaction cardno=0\tpin=12\tverified=15\tdooraddr=1\teventtype=0\tinoutstate=0\ttime_second=${packed}\tindex=3`, TZ);
    expect(r.map((e) => [e.member, e.method, local(e.at)])).toEqual([[12, "face", "2026-06-15 18:30:05"]]);
  });
  it("ignores refusals, strangers, alarms and junk", () => {
    expect(parseZkEvents([live("12", 23), live("12", 27), live("12", 29), live("0", 0), live("", 0), live("0", 200), "garbage", "", "pin=12\tevent=0", "pin=12\teventtype=0\ttime_second=x"].join("\n"), TZ)).toEqual([]);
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

describe("Dahua event", () => {
  it("reads both layouts and the opening method", () => {
    const flat = { Events: [{ EventBaseInfo: { Code: "AccessControl" }, UserID: "12", Method: 15, Status: 1 }] };
    const nested = { Events: [{ Code: "AccessControl", Data: { UserID: "7", Method: 6 } }, { Code: "AccessControl", Data: { UserID: "8", Method: 1, Status: 1 } }] };
    expect(parseDahuaEvents(flat, now)).toEqual([{ member: 12, method: "face", at: now }]);
    expect(parseDahuaEvents(nested, now).map((e) => [e.member, e.method])).toEqual([[7, "fingerprint"], [8, "device"]]);
  });
  it("ignores refusals, other events and junk", () => {
    const refused = { Events: [{ Code: "AccessControl", Data: { UserID: "12", Method: 15, Status: 0 } }] };
    for (const v of [refused, { Events: [{ Code: "VideoMotion", Data: { UserID: "12" } }] }, { Events: [null, 3] }, {}, null, "x", []]) expect(parseDahuaEvents(v, now)).toEqual([]);
  });
});

describe("Anviz webhook", () => {
  it("reads UTC times with or without a zone", () => {
    const r = parseAnvizRecords({ records: [{ check_time: "2026-06-15 11:00:00", employee: { workno: "12" } }, { check_time: "2026-06-15T11:30:00+00:00", employee: { workno: "7" } }] });
    expect(r.map((e) => [e.member, e.at.toISOString()])).toEqual([[12, "2026-06-15T11:00:00.000Z"], [7, "2026-06-15T11:30:00.000Z"]]);
  });
  it("skips broken records", () => {
    for (const v of [null, {}, { records: "x" }, { records: [{ check_time: "nope", employee: { workno: "1" } }, { check_time: "2026-06-15 11:00:00" }] }]) expect(parseAnvizRecords(v)).toEqual([]);
  });
});

describe("entry in the address", () => {
  const read = (q: string) => parseQueryEntry(new URLSearchParams(q), now);
  it("reads the member and the method", () => {
    expect(read("member=12&type=Face")).toEqual({ member: 12, method: "face", at: now });
    expect(read("member=12&type=Fingerprint")?.method).toBe("fingerprint");
    expect(read("member=12")?.method).toBe("device");
  });
  it("ignores strangers and unreplaced variables", () => {
    for (const q of ["member=12&type=Null", "member=&type=Face", "member=$userid&type=$unlocktype", ""]) expect(read(q)).toBeNull();
  });
});

describe("model search", () => {
  const top = (q: string) => findModels(q)[0];
  it("recognises what is printed on the device", () => {
    expect(top("DS-K1T343MFWX")).toMatchObject({ brand: "Hikvision", model: "DS-K1T343", level: "documented" });
    expect(top("dhi-asi7213s-w")).toMatchObject({ brand: "Dahua", kind: "dahua" });
    expect(top("zkteco k40")).toMatchObject({ kind: "zkteco", model: "K40" });
    expect(top("uface800 plus")).toMatchObject({ model: "uFace800 Plus" });
  });
  it("never promises an unknown model", () => {
    expect(findModels("Hikvision ZZ999")).toEqual([{ brand: "Hikvision", model: null, kind: "hikvision", level: "check" }]);
    expect(findModels("Anviz")[0].level).toBe("check");
    expect(top("Suprema FaceStation F2")).toMatchObject({ kind: null, level: "none" });
    expect(findModels("Mantra MFS100")).toEqual([{ brand: "Mantra", model: null, kind: null, level: "none" }]);
    for (const q of ["", "x", "Nokia 3310", "!!!"]) expect(findModels(q)).toEqual([]);
  });
  it("finds every listed model by its own name", () => {
    for (const g of MODEL_GROUPS) for (const m of g.models) expect(findModels(`${g.brand} ${m}`).some((x) => x.model === m), `${g.brand} ${m}`).toBe(true);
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
