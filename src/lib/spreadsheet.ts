/**
 * Reads the first sheet of an Excel (.xlsx) or CSV file into rows of text, in the browser:
 * the file itself is never uploaded. Values only: no formulas, styles or macros.
 */
export class SpreadsheetError extends Error {
  constructor(public readonly code: "unsupported" | "too_large" | "unreadable") {
    super(code);
  }
}

const MAX_FILE = 10_000_000;
/** Limit on unpacked data, against "zip bombs". */
const MAX_UNPACKED = 60_000_000;

export async function readSpreadsheet(bytes: Uint8Array): Promise<string[][]> {
  if (bytes.length > MAX_FILE) throw new SpreadsheetError("too_large");
  // Old .xls files are a different, binary format.
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new SpreadsheetError("unsupported");
  try {
    const rows = bytes[0] === 0x50 && bytes[1] === 0x4b ? await readXlsx(bytes) : parseCsv(decodeText(bytes));
    return rows.filter((r) => r.some((c) => c !== ""));
  } catch (e) {
    throw e instanceof SpreadsheetError ? e : new SpreadsheetError("unreadable");
  }
}

function decodeText(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    // Excel's plain "CSV" on Windows.
    return new TextDecoder("windows-1252").decode(b);
  }
}

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "").replace(/^sep=.\r?\n/i, "");
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const count = (c: string) => first.split(c).length;
  const sep = [";", "\t", ","].reduce((a, b) => (count(b) > count(a) ? b : a));
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep || ch === "\n") {
      rows.at(-1)!.push(cell.trim());
      cell = "";
      if (ch === "\n") rows.push([]);
    } else if (ch !== "\r") cell += ch;
  }
  rows.at(-1)!.push(cell.trim());
  return rows;
}

/* ------------------------------- .xlsx = zip of XML files ------------------------------- */

async function unzip(b: Uint8Array) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new SpreadsheetError("unreadable");
  const files = new Map<string, { method: number; data: Uint8Array }>();
  let p = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + v.getUint16(p + 28, true)));
    const at = v.getUint32(p + 42, true);
    const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    files.set(name, { method: v.getUint16(p + 10, true), data: b.subarray(start, start + v.getUint32(p + 20, true)) });
    p += 46 + v.getUint16(p + 28, true) + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  let left = MAX_UNPACKED;
  return async (name: string): Promise<string | null> => {
    const f = files.get(name);
    if (!f) return null;
    const blob = new Blob([new Uint8Array(f.data)]).stream();
    const reader = (f.method === 8 ? blob.pipeThrough(new DecompressionStream("deflate-raw")) : blob).getReader();
    const decoder = new TextDecoder();
    let out = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return out + decoder.decode();
      left -= value.length;
      if (left < 0) throw new SpreadsheetError("too_large");
      out += decoder.decode(value, { stream: true });
    }
  };
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescapeXml = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e: string) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
    const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });
const attr = (tag: string, name: string) => new RegExp(`\\s(?:\\w+:)?${name}="([^"]*)"`).exec(tag)?.[1];
/** Text of a cell or shared string: its runs joined, phonetic hints left out. */
const textOf = (xml: string) =>
  unescapeXml([...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => m[1]).join(""));

const columnIndex = (ref: string) => [...ref.replace(/\d/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

async function readXlsx(bytes: Uint8Array): Promise<string[][]> {
  const file = await unzip(bytes);
  const workbook = await file("xl/workbook.xml");
  if (!workbook) throw new SpreadsheetError("unsupported");
  const rid = attr(/<(?:\w+:)?sheet\s[^>]*>/.exec(workbook)?.[0] ?? "", "id");
  const rel = [...((await file("xl/_rels/workbook.xml.rels")) ?? "").matchAll(/<(?:\w+:)?Relationship\s[^>]*>/g)].find((m) => attr(m[0], "Id") === rid)?.[0];
  const target = (rel && attr(rel, "Target")) || "worksheets/sheet1.xml";
  const sheet = await file(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
  if (sheet === null) throw new SpreadsheetError("unreadable");
  const shared = [...((await file("xl/sharedStrings.xml")) ?? "").matchAll(/<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => textOf(m[1]));

  return [...sheet.matchAll(/<(?:\w+:)?row(?:\s[^>]*)?(?<!\/)>([\s\S]*?)<\/(?:\w+:)?row>/g)].map((row) => {
    const cells: string[] = [];
    for (const m of row[1].matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const ref = attr(m[1] ?? "", "r");
      const i = ref ? columnIndex(ref) : cells.length;
      if (i < 0 || i > 200) continue;
      while (cells.length < i) cells.push("");
      const type = attr(m[1] ?? "", "t");
      const raw = unescapeXml(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(m[2] ?? "")?.[1] ?? "");
      let value = type === "s" ? (shared[Number(raw)] ?? "") : type === "inlineStr" ? textOf(m[2] ?? "") : type === "e" ? "" : raw;
      // Large numbers (phones) may be written 6.12345678E8.
      if (/^-?[\d.]+E[+-]?\d+$/i.test(value) && !type) value = String(Number(value));
      cells[i] = value.trim();
    }
    return cells;
  });
}
