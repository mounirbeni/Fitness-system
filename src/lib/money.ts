/** Money helpers. All amounts are integer centimes (1 DH = 100). */

const MAX_AMOUNT = 100_000_000_00; // 100M DH — sanity ceiling

/** Parses user input like "1 200", "1200,50", "1.200,50", "350.5" into centimes. */
export function parseDh(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    return Math.round(input * 100);
  }
  let s = input.trim().replace(/\s| | /g, "").replace(/(dh|mad)$/i, "");
  if (!s) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    // Both present: the last one is the decimal separator.
    if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (lastComma > -1) {
    s = s.replace(",", ".");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  const cents = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents > MAX_AMOUNT) return null;
  return cents;
}

const NBSP = "\u00a0";

/** Thousands grouping with non-breaking spaces — identical on server and browser (no ICU dependency). */
function group(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** Formats centimes as "1 200 DH" / "1 200,50 DH" (non-breaking spaces, deterministic). */
export function formatDh(cents: number, opts: { sign?: boolean } = {}): string {
  const abs = Math.abs(Math.round(cents));
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  // The left-to-right mark keeps the sign before the digits in Arabic text.
  const prefix = cents < 0 ? "\u200E−" : opts.sign && cents > 0 ? "\u200E+" : "";
  return `${prefix}${group(whole)}${frac ? `,${String(frac).padStart(2, "0")}` : ""}${NBSP}DH`;
}

/** Same, with the currency written in the visitor's language. */
export const formatDhIn = (locale: string, cents: number) => (locale.startsWith("ar") ? formatDh(cents).replace("DH", "درهم") : formatDh(cents));
