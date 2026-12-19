import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { staffMember } from "@/db/schema/app";
import { errorReport, type ErrorLevel, type ErrorSource } from "@/db/schema/monitoring";
import { LIMITS, clip, describeError, fingerprintOf, isControlFlow, sanitizeUrl } from "./error-format";

export type ReportContext = {
  source: ErrorSource;
  level?: ErrorLevel;
  route?: string | null;
  url?: string | null;
  method?: string | null;
  statusCode?: number | null;
  userId?: string | null;
  gymId?: string | null;
  userAgent?: string | null;
  digest?: string | null;
  /** Extra facts (ids, event types…). Never put secrets or request bodies here. */
  context?: Record<string, unknown>;
};

/**
 * Records an error in the error reports (admin › Rapports d'erreurs) and in the
 * runtime logs. Never throws: reporting must not turn one failure into two.
 */
export async function reportError(err: unknown, ctx: ReportContext): Promise<void> {
  if (isControlFlow(err)) return;
  const d = describeError(err);
  const level = ctx.level ?? "error";
  const log = level === "warning" ? console.warn : console.error;
  log(`[${ctx.source}] ${d.name}: ${d.message}`, ctx.route ?? ctx.url ?? "", err instanceof Error ? err : "");
  let gymId = ctx.gymId ?? null;
  if (!gymId && ctx.userId) {
    // No gym picked in the switcher: the user's gym is the one they work in.
    gymId = await db
      .select({ id: staffMember.gymId })
      .from(staffMember)
      .where(and(eq(staffMember.userId, ctx.userId), eq(staffMember.active, true)))
      .limit(1)
      .then((r) => r[0]?.id ?? null)
      .catch(() => null);
  }
  try {
    await db.insert(errorReport).values({
      source: ctx.source,
      level,
      fingerprint: fingerprintOf({ source: ctx.source, name: d.name, message: d.message, stack: d.stack, route: ctx.route }),
      name: clip(d.name, LIMITS.name)!,
      message: clip(d.message, LIMITS.message)!,
      stack: clip(d.stack, LIMITS.stack),
      digest: ctx.digest ?? d.digest,
      route: clip(ctx.route ?? null, LIMITS.route),
      url: sanitizeUrl(ctx.url),
      method: ctx.method ?? null,
      statusCode: ctx.statusCode ?? null,
      userId: ctx.userId ?? null,
      gymId,
      userAgent: clip(ctx.userAgent ?? null, LIMITS.userAgent),
      context: ctx.context ?? null,
    });
  } catch (e) {
    console.error("[error-report] could not store report", e);
  }
}

/** Same as reportError, with who/where filled from the current request when there is one. */
export async function reportRequestError(err: unknown, ctx: ReportContext): Promise<void> {
  if (isControlFlow(err)) return;
  const extra: Partial<ReportContext> = {};
  try {
    const [{ headers, cookies }, { auth }, { ACTIVE_GYM_COOKIE }] = await Promise.all([import("next/headers"), import("./auth"), import("./context")]);
    const h = await headers();
    extra.userAgent = h.get("user-agent");
    extra.url = h.get("referer") ? new URL(h.get("referer")!).pathname : null;
    extra.gymId = (await cookies()).get(ACTIVE_GYM_COOKIE)?.value ?? null;
    const session = await Promise.race([auth.api.getSession({ headers: h }), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
    extra.userId = session?.user.id ?? null;
  } catch {
    // Outside a request, or the session store is the thing that failed: report without it.
  }
  await reportError(err, { ...extra, ...Object.fromEntries(Object.entries(ctx).filter(([, v]) => v != null)) } as ReportContext);
}
