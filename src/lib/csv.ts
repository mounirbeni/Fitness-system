/** CSV for spreadsheets: UTF-8 BOM and ";" so a French Excel opens it correctly. */
function cell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v).replace(".", ",");
  // Neutralise spreadsheet formulas, but keep plain phone numbers ("+212…") readable.
  const risky = /^[=+\-@\t\r]/.test(v) && !/^\+?\d+$/.test(v);
  return `"${(risky ? `'${v}` : v).replace(/"/g, '""')}"`;
}

export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return "\uFEFF" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}
