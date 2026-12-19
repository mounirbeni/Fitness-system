/**
 * Browser side of the error reports: sends an error to /api/errors.
 * Fire-and-forget, deduplicated per page load, and silent if it fails.
 */
const sent = new Set<string>();
let count = 0;
const MAX_PER_PAGE = 20;

export type ClientErrorKind = "window" | "promise" | "boundary" | "global-boundary" | "test";

export function sendClientError(err: unknown, kind: ClientErrorKind, extra?: { componentStack?: string | null }) {
  try {
    if (typeof window === "undefined") return;
    const e = err instanceof Error ? err : null;
    const name = e?.name || "Error";
    const message = e?.message || (typeof err === "string" ? err : safeJson(err)) || "(no message)";
    const stack = e?.stack ?? null;
    const digest = e && "digest" in e && e.digest != null ? String(e.digest) : null;
    const key = `${name}|${message}|${digest ?? ""}`;
    if (sent.has(key) || count >= MAX_PER_PAGE) return;
    sent.add(key);
    count++;
    const body = JSON.stringify({
      name,
      message: message.slice(0, 2000),
      stack: stack?.slice(0, 12000) ?? null,
      digest,
      kind,
      url: location.pathname + location.search,
      componentStack: extra?.componentStack?.slice(0, 4000) ?? null,
      viewport: `${innerWidth}x${innerHeight}`,
      online: navigator.onLine,
    });
    const blob = new Blob([body], { type: "application/json" });
    if (!(navigator.sendBeacon && navigator.sendBeacon("/api/errors", blob))) {
      void fetch("/api/errors", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
    }
  } catch {
    // never let reporting break the page
  }
}

function safeJson(v: unknown) {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}
