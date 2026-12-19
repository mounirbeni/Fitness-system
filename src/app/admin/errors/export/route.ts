import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/session";
import { getErrorExport, parseFilters } from "@/server/queries/error-reports";

export const dynamic = "force-dynamic";

const csvCell = (v: unknown) => {
  const s = v == null ? "" : v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
  // Neutralise spreadsheet formulas, quote everything.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** "Rapport d'erreurs" file: every error event of the period, as CSV (Excel) or JSON. */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if ((session?.user as { platformRole?: string | null } | undefined)?.platformRole !== "admin") {
    return new NextResponse("Not found", { status: 404 });
  }
  const { period } = parseFilters(Object.fromEntries(req.nextUrl.searchParams));
  const format = req.nextUrl.searchParams.get("format") === "json" ? "json" : "csv";
  const rows = await getErrorExport(period);
  const day = new Date().toISOString().slice(0, 10);
  const name = `rapport-erreurs-${day}-${period}.${format}`;

  if (format === "json") {
    const body = JSON.stringify({ generatedAt: new Date().toISOString(), period, count: rows.length, errors: rows }, null, 2);
    return new NextResponse(body, {
      headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" },
    });
  }
  const cols = ["createdAt", "level", "source", "name", "message", "url", "route", "method", "statusCode", "userEmail", "gymName", "digest", "fingerprint", "userAgent", "stack", "context"] as const;
  const lines = [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))];
  // BOM so Excel opens accents correctly.
  return new NextResponse("\uFEFF" + lines.join("\r\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" },
  });
}
