import "server-only";
import { audit } from "@/lib/audit";
import { getGymContext, type GymContext } from "@/lib/context";
import { toCsv } from "@/lib/csv";
import { addDays, isIsoDate, todayIn } from "@/lib/dates";
import { db } from "@/db";

type Table = { name: string; header: string[]; rows: (string | number | null | undefined)[][] };

/** CSV download for managers and owners. Every export is written to the activity journal. */
export async function csvExport(kind: "members" | "payments" | "expenses", build: (ctx: GymContext) => Promise<Table>) {
  const ctx = await getGymContext();
  if (!ctx.can("data.export")) return new Response("Forbidden", { status: 403 });
  const table = await build(ctx);
  await audit(db, { gymId: ctx.gym.id, actorId: ctx.user.id, action: `export.${kind}`, severity: ctx.role === "owner" ? "info" : "warning", metadata: { rows: table.rows.length } });
  return new Response(toCsv(table.header, table.rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${table.name}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

/** `from`/`to` query parameters, defaulting to the last 30 days. */
export function rangeFrom(req: Request, ctx: GymContext): { from: string; to: string } {
  const p = new URL(req.url).searchParams;
  const [from, to] = [p.get("from") ?? "", p.get("to") ?? ""];
  if (isIsoDate(from) && isIsoDate(to) && from <= to) return { from, to };
  const today = todayIn(ctx.gym.timezone);
  return { from: addDays(today, -29), to: today };
}
