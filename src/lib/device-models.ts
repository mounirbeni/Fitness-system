/** Catalogue behind the "is my device compatible?" search. Covered by tests/devices.test.ts. */
import type { DeviceKind } from "@/db/schema/app";

/**
 * documented: the manufacturer documents the connection for this model.
 * check: same family or brand, but the menu depends on the exact model and firmware.
 * none: the brand uses its own protocol or software, which MBNFit does not speak.
 * Nothing here has been tried on real hardware: the page says so.
 */
export type ModelLevel = "documented" | "check" | "none";
export type ModelGroup = { brand: string; kind: Exclude<DeviceKind, "kiosk" | "other"> | null; level: ModelLevel; models: readonly string[] };

const list = (s: string) => s.split(",").map((m) => m.trim());

export const MODEL_GROUPS: readonly ModelGroup[] = [
  {
    // ZKBio Time 9.0 supported device list (2024-09), attendance devices with PUSH.
    brand: "ZKTeco",
    kind: "zkteco",
    level: "documented",
    models: list(
      "SilkFP-101TA, SilkBio-100TC, SilkBio-101TC, MB2000, MB10, MB20, MB30, MBP10, MB160 Plus, MB360 Plus, MB460 Plus, IN05-A, UA300, UA760, UA860, S160-C, U160-C, U300-C, iClock260, iClock460, iClock560, S900, uFace202, uFace302, uFace402, uFace602, uFace800, uFace202 Plus, uFace302 Plus, uFace402 Plus, uFace602 Plus, uFace800 Plus, SFace900, FaceDepot 4A, F22, G3, G3 Plus, G3-H, G3 Pro, G4 Pro, G5, ProMA, ProMA-QR, ProMA-RF, ProFace X, MB560-VL, Horus E1, Horus E1-RFID, Horus E1-FP, Horus H1, Horus H1-FP",
    ),
  },
  {
    // Same list, access-control devices: attendance ("T&A") push or access-control push, both understood.
    brand: "ZKTeco",
    kind: "zkteco",
    level: "check",
    models: list(
      "SpeedFace-V3L, SpeedFace-V4L, SpeedFace-V5L, SpeedFace-H5L, SpeedFace M2, SpeedFace M3, SpeedFace M4, SmartAC1, RevFace15, SenseFace 2A, SenseFace 7, MultiBio 800-H, S880, G4, K40, K40 Pro, MB160, MB360, MB460",
    ),
  },
  { brand: "eSSL", kind: "zkteco", level: "check", models: list("X990, X2008, K21, K30, SilkBio, uFace, iFace, MB20, iClock 880") },
  // Brands built on ZKTeco firmware.
  { brand: "Identix", kind: "zkteco", level: "check", models: list("K21, X7") },
  { brand: "FingerTec", kind: "zkteco", level: "check", models: list("AC100C, TA100C, TA200 Plus, R3, Q2i, Face ID 5") },
  { brand: "Granding", kind: "zkteco", level: "check", models: list("FA210, GT210") },
  { brand: "BioMax", kind: "zkteco", level: "check", models: list("BM-FA600") },
  // Manufacturer pages list ISAPI for these series.
  { brand: "Hikvision", kind: "hikvision", level: "documented", models: list("DS-K1T331, DS-K1T341, DS-K1T343, DS-K1T670, DS-K1T681, DS-K1A340") },
  {
    brand: "Hikvision",
    kind: "hikvision",
    level: "check",
    models: list(
      "DS-K1T201, DS-K1T320, DS-K1T321, DS-K1T342, DS-K1T360, DS-K1T501, DS-K1T502, DS-K1T604, DS-K1T605, DS-K1T606, DS-K1T607, DS-K1T642, DS-K1T671, DS-K1T672, DS-K1T673, DS-K1T680, DS-K1T690, DS-K1T6QT, DS-K1T8003, DS-K1T804, DS-K1T805, DS-K1T981, DS-K1TA70, DS-K1A802, DS-K1A8503",
    ),
  },
  { brand: "Dahua", kind: "dahua", level: "check", models: list("ASI7213S, ASI7213X, ASI7213Y, ASI7213K, ASI7214, ASI3214, ASI6214") },
  // The cloud service sends the entries, whatever the terminal behind it.
  { brand: "Anviz", kind: "anviz", level: "documented", models: list("CrossChex Cloud") },
  { brand: "Akuvox", kind: "akuvox", level: "check", models: list("A08, E16, E18, R20, X915") },
  { brand: "Suprema", kind: null, level: "none", models: list("BioStar 2, BioStation, FaceStation, BioLite, BioEntry") },
  { brand: "Uniview", kind: null, level: "none", models: list("OET-213H") },
  { brand: "Matrix", kind: null, level: "none", models: list("COSEC ARGO, COSEC VEGA, COSEC PATH, COSEC DOOR") },
  { brand: "Virdi", kind: null, level: "none", models: list("AC-7000") },
  { brand: "Timmy", kind: null, level: "none", models: list("TM-AI07F") },
  { brand: "Realtime", kind: null, level: "none", models: [] },
  { brand: "Mantra", kind: null, level: "none", models: [] },
  { brand: "Secureye", kind: null, level: "none", models: [] },
];

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

export type ModelMatch = { brand: string; model: string | null; kind: ModelGroup["kind"]; level: ModelLevel };

/**
 * Finds a model from what is printed on the box ("DHI-ASI7213S-W", "ds k1t343mfwx", "zkteco k40").
 * A brand alone gives one answer per brand and level, with no model.
 */
export function findModels(query: string, limit = 6): ModelMatch[] {
  const raw = norm(query);
  if (raw.length < 2) return [];
  const brand = MODEL_GROUPS.find((g) => raw.includes(norm(g.brand)))?.brand;
  const q = brand ? raw.replace(norm(brand), "") : raw;
  const groups = brand ? MODEL_GROUPS.filter((g) => g.brand === brand) : MODEL_GROUPS;

  const hits = q.length < 2 ? [] : groups.flatMap((g) => g.models.flatMap((model) => {
    const m = norm(model);
    // Exact, then variant of a listed model (longest first), then still being typed.
    const score = m === q ? 1000 : m.length >= 3 && q.includes(m) ? 500 + m.length : m.includes(q) ? 100 - m.length : 0;
    return score ? [{ score, match: { brand: g.brand, model, kind: g.kind, level: g.level } }] : [];
  }));
  if (hits.length) {
    hits.sort((a, b) => b.score - a.score);
    // Once a listed model is recognised, the partial matches are only noise.
    const best = hits[0].score >= 500 ? hits.filter((h) => h.score === hits[0].score) : hits;
    return best.slice(0, limit).map((h) => h.match);
  }
  // Known brand, unknown model: never promised, only "check".
  if (brand) return [{ brand, model: null, kind: groups[0].kind, level: groups[0].level === "none" ? "none" : "check" }];
  return [];
}
