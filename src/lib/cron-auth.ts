import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Vercel Cron sends CRON_SECRET as a bearer token. */
export function isCron(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}
