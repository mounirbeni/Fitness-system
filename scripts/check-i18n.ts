/**
 * Verifies that every translation key used in src/ exists in every locale file,
 * and that all locales have the same key set. Run: npm run i18n:check
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const LOCALES = ["fr", "en", "ar"];
const ROOT = join(process.cwd(), "src");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|ts)$/.test(f) ? [p] : [];
  });
}

function flatten(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object" ? flatten(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

const staticKeys = new Set<string>();
const dynamicPrefixes = new Set<string>();
for (const file of walk(ROOT)) {
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/\bt\(\s*"([a-zA-Z0-9_.]+)"/g)) staticKeys.add(m[1]);
  for (const m of src.matchAll(/\bt\(\s*`([a-zA-Z0-9_.]+)\.\$\{/g)) dynamicPrefixes.add(m[1]);
  for (const m of src.matchAll(/\bt\(\s*`([a-zA-Z0-9_.]+)`/g)) staticKeys.add(m[1]);
  // i18n key literals passed around as data, e.g. labelKey: "nav.members"
  for (const m of src.matchAll(/(?:Key|key):\s*"([a-z][a-zA-Z0-9]*\.[a-zA-Z0-9_.]+)"/g)) staticKeys.add(m[1]);
}

let failed = false;
const sets: Record<string, Set<string>> = {};
for (const l of LOCALES) {
  const msgs = JSON.parse(readFileSync(join(process.cwd(), "messages", `${l}.json`), "utf8"));
  const keys = new Set(flatten(msgs));
  sets[l] = keys;
  const missing = [...staticKeys].filter((k) => !keys.has(k));
  const missingPrefixes = [...dynamicPrefixes].filter((p) => ![...keys].some((k) => k.startsWith(p + ".")));
  if (missing.length || missingPrefixes.length) {
    failed = true;
    console.error(`✖ ${l}: ${missing.length} missing keys`);
    for (const k of missing) console.error(`   ${k}`);
    for (const p of missingPrefixes) console.error(`   ${p}.* (dynamic)`);
  }
}
const [a, ...rest] = LOCALES;
for (const b of rest) {
  const onlyA = [...sets[a]].filter((k) => !sets[b].has(k));
  const onlyB = [...sets[b]].filter((k) => !sets[a].has(k));
  if (onlyA.length || onlyB.length) {
    failed = true;
    console.error(`✖ ${a}/${b} differ:`, { [`only_${a}`]: onlyA, [`only_${b}`]: onlyB });
  }
}
console.log(`${staticKeys.size} static keys, ${dynamicPrefixes.size} dynamic prefixes checked.`);
if (failed) process.exit(1);
console.log("✔ translations complete");
