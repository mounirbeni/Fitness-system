import { ACTIVITY_IDS, normalizeActivities } from "./activities";
import { z } from "zod";
import { parseDh } from "./money";
import { isIsoDate } from "./dates";

/** Trimmed string; empty → undefined. */
export const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const requiredText = (max = 200) => z.string().trim().min(1).max(max);

/** Moroccan-friendly phone: digits, spaces, +, -, (). 6–20 chars. */
export const optionalPhone = z
  .string()
  .trim()
  .max(30)
  .optional()
  .transform((v) => (v ? v.replace(/[^\d+]/g, "") : undefined))
  .refine((v) => v === undefined || /^\+?\d{6,15}$/.test(v), { message: "v:phone" });

export const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => v === undefined || z.email().safeParse(v).success, { message: "v:email" });

export const isoDate = z.string().refine(isIsoDate, { message: "v:date" });
export const optionalIsoDate = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => v === undefined || isIsoDate(v), { message: "v:date" });

/** Money input in DH → centimes. */
export const money = (opts: { min?: number; emptyAsZero?: boolean } = {}) =>
  z.union([z.string(), z.number()]).transform((v, ctx) => {
    if (typeof v === "string" && v.trim() === "") {
      if (opts.emptyAsZero) return 0;
      ctx.addIssue({ code: "custom", message: "v:required" });
      return z.NEVER;
    }
    const cents = parseDh(v as string | number);
    if (cents === null || cents < (opts.min ?? 0)) {
      ctx.addIssue({ code: "custom", message: "v:amount" });
      return z.NEVER;
    }
    return cents;
  });

export const optionalTime = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => v === undefined || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), { message: "v:time" });

export const idSchema = z.string().uuid();

/** Comma-separated activity ids from ActivityPicker → validated, ordered, deduplicated list (≥ 1). */
export const activitiesField = z
  .string()
  .default("")
  .transform((v) => normalizeActivities(v.split(",").map((x) => x.trim())))
  .pipe(z.array(z.enum(ACTIVITY_IDS)).min(1, "v:activities_required"));

/** Optional single activity for a plan ("" = general access). */
export const optionalActivity = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.enum(ACTIVITY_IDS).nullable());

/** Page number from a query string: always a sane positive integer (junk like "1e99" or "1.5" never reaches SQL). */
export function pageParam(v: unknown): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), 100_000) : 1;
}

/** Escapes LIKE wildcards in user input. */
export const escapeLike = (s: string) => s.replace(/[%_\\]/g, (m) => "\\" + m);

/**
 * Digits to look for in stored phone numbers, without the Moroccan prefix, so
 * "0612…", "+212 612…" and "00212612…" all find the same member. null = not a phone search.
 */
export function phoneSearchDigits(q: string): string | null {
  if (!/^[\d\s+().-]+$/.test(q)) return null;
  const digits = q.replace(/\D/g, "").replace(/^(?:00212|212|0)(?=\d)/, "");
  return digits.length >= 3 ? digits : null;
}
