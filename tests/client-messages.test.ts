import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import en from "../messages/en.json";

/**
 * Follows the imports of every route down to its client components and checks that the
 * namespaces they use are declared by the layouts above (see src/i18n/client-messages.tsx).
 */
const SRC = resolve(__dirname, "../src");
const NAMESPACES = new Set(Object.keys(en));

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const source = new Map<string, string>();
const read = (f: string) => source.get(f) ?? (source.set(f, readFileSync(f, "utf8")), source.get(f)!);

function resolveImport(from: string, spec: string) {
  const base = spec.startsWith("@/") ? join(SRC, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
  if (!base) return null;
  return [base, `${base}.tsx`, `${base}.ts`, join(base, "index.ts"), join(base, "index.tsx")].find((p) => existsSync(p) && statSync(p).isFile() && /\.tsx?$/.test(p)) ?? null;
}

const isClient = (f: string) => /^\s*["']use client["']/.test(read(f));
const isAction = (f: string) => /^\s*["']use server["']/.test(read(f));

function used(file: string, inClient = false, seen = new Set<string>(), out = new Set<string>()) {
  const client = inClient || isClient(file);
  // A server component may send its own namespaces to the client components it renders.
  const own = /<ClientMessages namespaces=\{\[([^\]]*)\]/.exec(read(file));
  if (own && !client && !seen.has(`own|${file}`)) {
    const has = new Set([...own[1].matchAll(/"(\w+)"/g)].map((x) => x[1]));
    // Followed separately: files met here still count when another path leads to them.
    for (const n of used(file, false, new Set([`own|${file}`]))) if (!has.has(n)) out.add(n);
    return out;
  }
  const id = `${file}|${client}`;
  if (seen.has(id) || isAction(file)) return out;
  seen.add(id);
  const code = read(file);
  if (client) for (const m of code.matchAll(/["'`]([a-zA-Z]+)\.[a-zA-Z$]/g)) if (NAMESPACES.has(m[1])) out.add(m[1]);
  for (const m of code.matchAll(/(?:import|export)\s+(?!type\b)[^;]*?from\s+["']([^"']+)["']/g)) {
    const next = resolveImport(file, m[1]);
    if (next) used(next, client, seen, out);
  }
  return out;
}

/** Namespaces declared in one file: messagesLayout("a", "b"), or the NAMESPACES list of a layout or page. */
const declared = (file: string) =>
  [...read(file).matchAll(/(?:messagesLayout\(|CLIENT_NAMESPACES = \[)([^)\]]*)/g)].flatMap((m) => [...m[1].matchAll(/"(\w+)"/g)].map((x) => x[1]));

const routes = walk(join(SRC, "app")).filter((f) => /\/(page|layout|error|not-found|loading)\.tsx$/.test(f));

describe("messages sent to the browser", () => {
  it.each(routes.map((f) => [f.slice(SRC.length + 1), f]))("%s", (_, file) => {
    const have = new Set(declared(file));
    for (let dir = dirname(file); dir.startsWith(join(SRC, "app")); dir = dirname(dir)) {
      const layout = join(dir, "layout.tsx");
      if (existsSync(layout)) declared(layout).forEach((n) => have.add(n));
    }
    expect([...used(file)].filter((n) => !have.has(n)).sort()).toEqual([]);
  });
});
