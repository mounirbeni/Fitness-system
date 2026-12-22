/**
 * Date helpers. Calendar dates are "YYYY-MM-DD" strings (no time, no timezone).
 * "Today" and wall-clock time are always computed in the gym's timezone.
 */
import type { DurationUnit } from "@/db/schema/app";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(s: string): boolean {
  if (!ISO_DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function parts(date: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** Today's calendar date in the given timezone. */
export function todayIn(timeZone: string, now = new Date()): string {
  return parts(now, timeZone).date;
}

/** Current wall-clock time "HH:MM" in the given timezone. */
export function timeIn(timeZone: string, now = new Date()): string {
  return parts(now, timeZone).time;
}

const toUtc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const fromUtc = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(iso: string, days: number): string {
  const d = toUtc(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

function addMonthsClamped(iso: string, months: number): string {
  const d = toUtc(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return fromUtc(d);
}

/**
 * Inclusive end date of a period starting on `start`.
 * 1 month from 2026-01-15 → 2026-02-14. 1 day → same day.
 */
export function periodEnd(start: string, value: number, unit: DurationUnit): string {
  switch (unit) {
    case "day":
      return addDays(start, value - 1);
    case "week":
      return addDays(start, value * 7 - 1);
    case "month":
      return addDays(addMonthsClamped(start, value), -1);
    case "year":
      return addDays(addMonthsClamped(start, value * 12), -1);
  }
}

/** First and last day of a "YYYY-MM" month. */
export function monthRange(month: string): { from: string; to: string } {
  const from = `${month}-01`;
  return { from, to: addDays(addMonthsClamped(from, 1), -1) };
}

/** "YYYY-MM" shifted by n months. */
export function shiftMonth(month: string, n: number): string {
  return addMonthsClamped(`${month}-01`, n).slice(0, 7);
}

export function isIsoMonth(s: string): boolean {
  return /^20\d{2}-(0[1-9]|1[0-2])$/.test(s);
}

/** Whole days from a to b (b - a). */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtc(b).getTime() - toUtc(a).getTime()) / 86_400_000);
}

/** UTC instant of local midnight for `iso` in `timeZone` (DST-safe to the minute). */
export function startOfDayUtc(iso: string, timeZone: string): Date {
  // Start from UTC midnight and correct by the zone offset at that instant.
  const guess = toUtc(iso);
  const local = parts(guess, timeZone);
  const localAsUtc = new Date(`${local.date}T${local.time}:00Z`);
  const offsetMs = localAsUtc.getTime() - guess.getTime();
  return new Date(guess.getTime() - offsetMs);
}

/** UTC instant of a local wall-clock time ("HH:MM[:SS]") in `timeZone`. */
export function zonedToUtc(iso: string, time: string, timeZone: string): Date {
  const guess = new Date(`${iso}T${time.length === 5 ? `${time}:00` : time}Z`);
  const local = parts(guess, timeZone);
  const seconds = guess.getTime() % 60_000;
  return new Date(guess.getTime() - (new Date(`${local.date}T${local.time}:00Z`).getTime() + seconds - guess.getTime()));
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function isoWeekday(iso: string): number {
  return toUtc(iso).getUTCDay() || 7;
}

/** Monday of the week containing `iso`. */
export function weekStart(iso: string): string {
  return addDays(iso, 1 - isoWeekday(iso));
}

/** Is "HH:MM" `now` inside [from, to]? Supports overnight windows (22:00 → 02:00). */
export function inTimeWindow(now: string, from?: string | null, to?: string | null): boolean {
  if (!from || !to) return true;
  if (from <= to) return now >= from && now <= to;
  return now >= from || now <= to;
}

/** Whole days remaining until `date` (rounded up, never negative). */
export function daysUntil(date: Date, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((date.getTime() - now.getTime()) / 86_400_000));
}
