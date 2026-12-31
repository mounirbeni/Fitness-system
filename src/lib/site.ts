/**
 * Pure helpers for the public gym website (/<slug>, served by /g/<slug>).
 */

/** Paths a gym slug must never take (app routes, assets, obvious impersonation). */
const RESERVED = new Set([
  "admin", "api", "app", "auth", "billing", "dashboard", "g", "help", "invite", "login", "logout",
  "mbnfit", "members", "new", "onboarding", "plans", "print", "settings", "sign-in", "sign-up",
  "site", "static", "support", "www",
  // The short address /<slug> shares its first segment with these routes.
  "account", "activity", "cash", "check-in", "classes", "devices", "expenses", "forgot-password", "iclock", "kiosk",
  "payments", "prospects", "quote", "reset-password", "shop", "staff", "verify-email",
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

/** Accepts "@handle", "handle" or a tiktok.com address; returns the bare handle or null. */
export function tiktokHandle(input: string | null | undefined): string | null {
  if (!input) return null;
  let v = input.trim();
  const m = /^(?:https?:\/\/)?(?:www\.|m\.)?tiktok\.com\/@([^/?#]+)/i.exec(v);
  if (m) v = m[1];
  v = v.replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v : null;
}

/** Accepts a page name or a facebook.com address; returns the path after facebook.com/ or null. */
export function facebookPath(input: string | null | undefined): string | null {
  if (!input) return null;
  let v = input.trim();
  const m = /^(?:https?:\/\/)?(?:(?:www|m|web|fr-fr|ar-ar)\.)?(?:facebook|fb)\.com\/(.+)$/i.exec(v);
  if (m) {
    v = m[1];
    const id = /^profile\.php\?(?:.*&)?id=(\d{5,20})/.exec(v) ?? /^(?:people|p)\/[^/?#]*?(\d{8,20})\/?(?:[?#]|$)/.exec(v) ?? /^people\/[^/]+\/(\d{5,20})/.exec(v);
    if (id) return `profile.php?id=${id[1]}`;
    const share = /^share\/([A-Za-z0-9]{4,40})/.exec(v);
    if (share) return `share/${share[1]}`;
    v = v.split(/[/?#]/)[0];
  }
  v = v.replace(/^@/, "");
  return /^[A-Za-z0-9.-]{2,60}$/.test(v) && !/\.php$/i.test(v) ? v : null;
}

export type Social = { id: "instagram" | "facebook" | "tiktok"; label: string; href: string };

export function socialLinks(s: { instagram: string | null; facebook: string | null; tiktok: string | null }): Social[] {
  const out: Social[] = [];
  if (s.instagram) out.push({ id: "instagram", label: "Instagram", href: `https://www.instagram.com/${s.instagram}` });
  if (s.facebook) out.push({ id: "facebook", label: "Facebook", href: `https://www.facebook.com/${s.facebook}` });
  if (s.tiktok) out.push({ id: "tiktok", label: "TikTok", href: `https://www.tiktok.com/@${s.tiktok}` });
  return out;
}

/** Google Maps search link for an address. */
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

/** Google Maps embed for an address (the page CSP allows frames from www.google.com for this). */
export function mapsEmbedUrl(parts: (string | null | undefined)[]): string | null {
  const q = parts.map((p) => p?.trim()).filter(Boolean).join(", ");
  return q ? `https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed` : null;
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
type Day = (typeof DAYS)[number];

/** French, English and Arabic day names (and short forms) → index in DAYS. */
const DAY_WORDS: [RegExp, number][] = [
  [/^(lundi|lun|monday|mon|الاثنين|الإثنين)\.?$/i, 0],
  [/^(mardi|mar|tuesday|tue|tues|الثلاثاء)\.?$/i, 1],
  [/^(mercredi|mer|wednesday|wed|الأربعاء|الاربعاء)\.?$/i, 2],
  [/^(jeudi|jeu|thursday|thu|thurs|الخميس)\.?$/i, 3],
  [/^(vendredi|ven|friday|fri|الجمعة)\.?$/i, 4],
  [/^(samedi|sam|saturday|sat|السبت)\.?$/i, 5],
  [/^(dimanche|dim|sunday|sun|الأحد|الاحد)\.?$/i, 6],
];
const EVERY_DAY = /^(tous les jours|7\s*j\s*\/\s*7|7\/7|every\s*day|daily|كل يوم|كل الأيام|طيلة الأسبوع)$/i;

function dayIndex(word: string): number | null {
  const w = word.trim();
  for (const [re, i] of DAY_WORDS) if (re.test(w)) return i;
  return null;
}

function days(label: string): Day[] | null {
  const l = label.trim();
  if (EVERY_DAY.test(l)) return [...DAYS];
  const range = l.split(/\s*(?:[–—-]|à|au|to|إلى)\s*/i);
  if (range.length === 2) {
    const a = dayIndex(range[0]);
    const b = dayIndex(range[1]);
    if (a === null || b === null) return null;
    const out: Day[] = [];
    for (let i = a; ; i = (i + 1) % 7) {
      out.push(DAYS[i]);
      if (i === b) break;
    }
    return out;
  }
  const list = l.split(/\s*[,/&]\s*|\s+et\s+|\s+and\s+/i).map(dayIndex);
  return list.length && list.every((i) => i !== null) ? list.map((i) => DAYS[i as number]) : null;
}

function time(s: string): string | null {
  const m = /^(\d{1,2})\s*(?:h|:)?\s*(\d{2})?$/i.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 24 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

export type OpeningHours = { "@type": "OpeningHoursSpecification"; dayOfWeek: Day[]; opens: string; closes: string };

/**
 * schema.org opening hours from the free-form hours text. Only lines that read clearly
 * ("Lundi – Dimanche : 8h – 22h", "Tous les jours : 08:00 - 22:00") are kept; the rest are skipped.
 */
export function openingHoursSpec(text: string | null | undefined): OpeningHours[] {
  return hoursLines(text).flatMap(({ label, value }) => {
    if (!value) return [];
    const d = days(label);
    const t = value.split(/\s*(?:[–—-]|à|to|إلى)\s*/i);
    if (!d || t.length !== 2) return [];
    const opens = time(t[0]);
    const closes = time(t[1]);
    return opens && closes ? [{ "@type": "OpeningHoursSpecification" as const, dayOfWeek: d, opens, closes }] : [];
  });
}

/** Moroccan numbers in international form (0661…/212661… → +212661…); others as written. */
export function intlPhone(phone: string): string {
  const p = phone.replace(/[\s.()-]/g, "");
  if (/^0[5-8]\d{8}$/.test(p)) return `+212${p.slice(1)}`;
  if (/^(?:00)?212[5-8]\d{8}$/.test(p)) return `+${p.replace(/^00/, "")}`;
  return phone.trim();
}
