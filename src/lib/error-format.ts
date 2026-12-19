/**
 * Pure helpers for error reports (no server imports, so they are unit-tested
 * and shared by the server reporter and the /api/errors endpoint).
 */
import { createHash } from "node:crypto";

export const LIMITS = { name: 120, message: 2000, stack: 12000, url: 600, route: 200, userAgent: 400 } as const;

export const clip = (s: string | null | undefined, max: number) => (s == null ? null : s.length > max ? s.slice(0, max - 1) + "…" : s);

/** Name, message, stack and digest of any thrown value. */
export function describeError(err: unknown): { name: string; message: string; stack: string | null; digest: string | null } {
  if (err instanceof Error) {
    const digest = "digest" in err && err.digest != null ? String(err.digest) : null;
    let stack = err.stack ?? null;
    // Keep the cause chain: it is often where the real problem is (e.g. a DB error under a wrapper).
    let cause = (err as { cause?: unknown }).cause;
    for (let i = 0; cause && i < 3; i++) {
      const c = cause instanceof Error ? `${cause.name}: ${cause.message}\n${cause.stack ?? ""}` : String(cause);
      stack = `${stack ?? ""}\nCaused by: ${c}`;
      cause = cause instanceof Error ? (cause as { cause?: unknown }).cause : undefined;
    }
    return { name: err.name || "Error", message: err.message || "(no message)", stack, digest };
  }
  if (typeof err === "string") return { name: "Error", message: err, stack: null, digest: null };
  try {
    return { name: "NonError", message: JSON.stringify(err) ?? String(err), stack: null, digest: null };
  } catch {
    return { name: "NonError", message: String(err), stack: null, digest: null };
  }
}

const SECRET_SEGMENT_AFTER = new Set(["invite", "reset-password", "verify-email", "token"]);
const SAFE_QUERY = new Set(["preview", "paypal", "welcome", "tab", "status", "period", "source", "page", "q"]);

/**
 * Path + harmless query keys only. Tokens in paths (invite links…) and any
 * query value that is not on the allow-list are replaced.
 */
export function sanitizeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw, "http://x");
  } catch {
    return clip(raw.split("?")[0], LIMITS.url);
  }
  const parts = u.pathname.split("/");
  for (let i = 1; i < parts.length; i++) if (SECRET_SEGMENT_AFTER.has(parts[i - 1]) && parts[i]) parts[i] = "[redacted]";
  const q = [...u.searchParams.keys()].map((k) => (SAFE_QUERY.has(k) ? `${k}=${encodeURIComponent(u.searchParams.get(k) ?? "")}` : `${k}=[redacted]`));
  return clip(parts.join("/") + (q.length ? `?${q.join("&")}` : ""), LIMITS.url);
}

/** Message with volatile parts (ids, numbers, quoted values) removed, for grouping. */
export function normalizeMessage(msg: string) {
  return msg
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<id>")
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, "<token>")
    .replace(/\(debug_id [^)]+\)/g, "")
    .replace(/\d+/g, "#")
    .replace(/(["'`]).*?\1/g, "<str>")
    .trim()
    .slice(0, 300);
}

/**
 * First stack frame in our own source (not node_modules, node internals or
 * compiled build chunks, whose file names change with every deployment).
 * Returns "" when there is none, so grouping falls back to name + message + route.
 */
export function topAppFrame(stack: string | null) {
  if (!stack) return "";
  for (const line of stack.split("\n").slice(1, 40)) {
    const l = line.trim();
    if (!l.startsWith("at ") && !l.includes("@")) continue;
    if (/node_modules|node:internal|<anonymous>|\[native code\]|\/\.next\/|\/_next\//.test(l)) continue;
    // Keep the path from src/ on (no host or machine-specific prefix), drop line/column numbers.
    return l
      .replace(/\(?(?:[a-z]+:\/\/\/?|\/)[^()\s]*?(?=src\/)/i, (m) => (m.startsWith("(") ? "(" : ""))
      .replace(/:\d+:\d+\)?$/, "")
      .replace(/\?[^)\s]*/, "")
      .slice(0, 200);
  }
  return "";
}

export function fingerprintOf(parts: { source: string; name: string; message: string; stack: string | null; route?: string | null }) {
  const key = [parts.source === "client" ? "client" : "server", parts.name, normalizeMessage(parts.message), topAppFrame(parts.stack), parts.route ?? ""].join("|");
  return createHash("sha1").update(key).digest("hex").slice(0, 16);
}

/** Next.js control-flow "errors" (redirect, notFound…) are not failures. */
export function isControlFlow(err: unknown) {
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : "";
  return /^(NEXT_REDIRECT|NEXT_NOT_FOUND|NEXT_HTTP_ERROR_FALLBACK|DYNAMIC_SERVER_USAGE|BAILOUT_TO_CLIENT_SIDE_RENDERING)/.test(digest);
}

/** Browser noise that is not ours: extensions, cross-origin scripts, benign layout warnings. */
export function isBrowserNoise(message: string, stack: string | null) {
  if (/^Script error\.?$/i.test(message)) return true;
  if (/ResizeObserver loop/i.test(message)) return true;
  if (stack && /(chrome|moz|safari(-web)?)-extension:\/\//.test(stack)) return true;
  return false;
}

/** "Chrome 131 · Android" from a user-agent string (good enough for a report). */
export function shortUserAgent(ua: string | null | undefined) {
  if (!ua) return "—";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  const m =
    /(Edg|OPR|SamsungBrowser)\/(\d+)/.exec(ua) ?? /(Firefox|FxiOS)\/(\d+)/.exec(ua) ?? /(Chrome|CriOS)\/(\d+)/.exec(ua) ?? (/Safari/.test(ua) ? /(Version)\/(\d+)/.exec(ua) : null);
  const names: Record<string, string> = { Edg: "Edge", OPR: "Opera", SamsungBrowser: "Samsung Internet", FxiOS: "Firefox", CriOS: "Chrome", Version: "Safari" };
  const browser = m ? `${names[m[1]] ?? m[1]} ${m[2]}` : /bot|crawl|spider/i.test(ua) ? "Bot" : "Other";
  return os ? `${browser} · ${os}` : browser;
}
