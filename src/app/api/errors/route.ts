import { NextResponse, type NextRequest } from "next/server";
import { and, count, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { errorReport } from "@/db/schema/monitoring";
import { auth } from "@/lib/auth";
import { ACTIVE_GYM_COOKIE } from "@/lib/context";
import { fingerprintOf, isBrowserNoise } from "@/lib/error-format";
import { reportError } from "@/lib/error-report";

export const dynamic = "force-dynamic";

const MAX_BODY = 32 * 1024;
const schema = z.object({
  name: z.string().max(200).default("Error"),
  message: z.string().max(4000),
  stack: z.string().max(16000).nullish(),
  digest: z.string().max(100).nullish(),
  kind: z.enum(["window", "promise", "boundary", "global-boundary", "test"]),
  url: z.string().max(2000).nullish(),
  componentStack: z.string().max(6000).nullish(),
  viewport: z.string().max(20).nullish(),
  online: z.boolean().nullish(),
});

/** Only our own pages may report (blocks other sites from filling the table). */
function sameOrigin(req: NextRequest) {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = req.headers.get("origin");
  return origin === req.nextUrl.origin;
}

/** Browser errors sent by src/lib/client-error.ts. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return new NextResponse(null, { status: 403 });
  if (Number(req.headers.get("content-length") ?? "0") > MAX_BODY) return new NextResponse(null, { status: 413 });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return new NextResponse(null, { status: 413 });

  let parsed: z.infer<typeof schema>;
  try {
    const r = schema.safeParse(JSON.parse(raw));
    if (!r.success) return new NextResponse(null, { status: 400 });
    parsed = r.data;
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const stack = parsed.stack ?? null;
  if (isBrowserNoise(parsed.message, stack)) return new NextResponse(null, { status: 204 });

  // Flood guard: a broken page in a loop, or abuse, cannot fill the table.
  const fingerprint = fingerprintOf({ source: "client", name: parsed.name, message: parsed.message, stack });
  const [{ recent }] = await db
    .select({ recent: count() })
    .from(errorReport)
    .where(and(eq(errorReport.source, "client"), gt(errorReport.createdAt, sql`now() - interval '1 minute'`)));
  if (recent >= 120) return new NextResponse(null, { status: 429 });
  const [{ same }] = await db
    .select({ same: count() })
    .from(errorReport)
    .where(and(eq(errorReport.fingerprint, fingerprint), gt(errorReport.createdAt, sql`now() - interval '10 minutes'`)));
  if (same >= 20) return new NextResponse(null, { status: 204 });

  let userId: string | null = null;
  try {
    const session = await Promise.race([auth.api.getSession({ headers: req.headers }), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
    userId = session?.user.id ?? null;
  } catch {
    // report anonymously
  }

  const err = Object.assign(new Error(parsed.message), { name: parsed.name, stack: stack ?? undefined });
  await reportError(err, {
    source: parsed.kind === "test" ? "test" : "client",
    level: parsed.kind === "test" ? "warning" : "error",
    url: parsed.url ?? req.headers.get("referer"),
    method: "GET",
    digest: parsed.digest ?? null,
    userId,
    gymId: req.cookies.get(ACTIVE_GYM_COOKIE)?.value ?? null,
    userAgent: req.headers.get("user-agent"),
    context: { kind: parsed.kind, componentStack: parsed.componentStack ?? null, viewport: parsed.viewport ?? null, online: parsed.online ?? null },
  });
  return new NextResponse(null, { status: 204 });
}
