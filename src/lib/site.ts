/**
 * Pure helpers for the public gym website (/g/<slug>).
 */

/** Paths a gym slug must never take (app routes, assets, obvious impersonation). */
const RESERVED = new Set([
  "admin", "api", "app", "auth", "billing", "dashboard", "g", "help", "invite", "login", "logout",
  "mbnfit", "members", "new", "onboarding", "plans", "print", "settings", "sign-in", "sign-up",
  "site", "static", "support", "www",
]);

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Normalises user input into a slug candidate (lower-case, dashes); validation is separate. */
export function normalizeSlug(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isValidSlug(slug: string): boolean {
  return slug.length >= 3 && slug.length <= 40 && SLUG_RE.test(slug) && !RESERVED.has(slug);
}

/** Accepts "@handle", "handle" or an instagram.com URL; returns the bare handle or null. */
export function instagramHandle(input: string | null | undefined): string | null {
  if (!input) return null;
  let v = input.trim();
  const m = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i.exec(v);
  if (m) v = m[1];
  v = v.replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v : null;
}

/** Google Maps search link for an address (no embed: keeps the CSP strict). */
export function mapsUrl(parts: (string | null | undefined)[]): string | null {
  const q = parts.map((p) => p?.trim()).filter(Boolean).join(", ");
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
}

/** Splits free-form opening hours into display lines ("Day : hours" pairs when possible). */
export function hoursLines(text: string | null | undefined): { label: string; value: string | null }[] {
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((l) => {
      // A colon is the clearest separator ("Lun – Ven : 6h – 23h"); a spaced dash or bar is the fallback ("Dimanche - fermé").
      const m = /\s*:\s+|\s+:\s*/.exec(l) ?? /\s[|–-]\s/.exec(l);
      if (!m || m.index === 0) return { label: l, value: null };
      return { label: l.slice(0, m.index).trim(), value: l.slice(m.index + m[0].length).trim() || null };
    });
}
