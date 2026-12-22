/** Turns the columns of someone else's member list into our fields. Pure: covered by tests/import.test.ts. */
import { isIsoDate } from "./dates";

export const IMPORT_FIELDS = ["fullName", "firstName", "lastName", "phone", "email", "memberNumber", "gender", "birthDate", "nationalId", "address", "notes", "planName", "startDate", "endDate"] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
export type ImportRow = Partial<Record<Exclude<ImportField, "fullName">, string>>;
/** Column of the file for each field. */
export type ImportMapping = Partial<Record<ImportField, number>>;

export const MAX_IMPORT_ROWS = 5000;
export const IMPORT_BATCH = 200;

/** Lower case, no accents, no punctuation: "Date d'expiration" → "date d expiration". */
export const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u064b-\u065f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Header names seen in French, English and Arabic lists. The first field that matches takes the column. */
const HEADERS: [ImportField, RegExp][] = [
  ["memberNumber", /^(n|no|num|numero|number|id|code|matricule)$|(numero|n|no|num|code|id|number).*(adherent|membre|member|client)|(member|client|adherent).*(number|no|id|code)|رقم.*(العضو|المشترك|الانخراط)|^الرقم$/],
  ["firstName", /prenom|first ?name|given ?name|الاسم (الشخصي|الاول)/],
  ["fullName", /nom.*prenom|nom complet|full ?name|^(name|membre|member|adherent|client)$|الاسم الكامل|^(الاسم|العضو|المشترك)$/],
  ["lastName", /^nom|last ?name|surname|family ?name|اللقب|الاسم العائلي/],
  ["phone", /tel|phone|gsm|mobile|portable|whatsapp|هاتف|جوال|واتساب/],
  ["email", /mail|البريد|ايميل/],
  ["birthDate", /naissance|birth|dob|ميلاد|ازدياد/],
  ["gender", /sexe|genre|gender|^sex$|الجنس|النوع/],
  ["nationalId", /^cin|^cni|carte nationale|identite|national id|بطاقة|هوية/],
  ["endDate", /^(date )?(de )?fin|expir|echeance|end|until|valid|jusqu|انتهاء|نهاية/],
  ["startDate", /debut|start|from|inscription|abonnement le|joined|بداية|بدء|تسجيل/],
  ["planName", /formule|abonnement|offre|pack|plan|membership|subscription|type|اشتراك|باقة|عرض/],
  ["address", /adresse|address|عنوان/],
  ["notes", /note|remarque|observation|comment|ملاحظ/],
];

export function guessMapping(headers: readonly string[]): ImportMapping {
  const map: ImportMapping = {};
  headers.forEach((h, i) => {
    const name = plain(h);
    if (!name) return;
    // "Nom et prénom" is one column with both, not a first name.
    const field = /nom (et )?prenom|prenom (et )?nom/.test(name) ? "fullName" : HEADERS.find(([f, re]) => map[f] === undefined && re.test(name))?.[0];
    if (field && map[field] === undefined) map[field] = i;
  });
  if (map.firstName !== undefined && map.lastName !== undefined) delete map.fullName;
  return map;
}

/** "31/12/2026", "2026-12-31", "31-12-26" or an Excel day number → ISO date. Day first, as in Morocco. */
export function importDate(v: string): string | undefined {
  const s = v.trim();
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86_400_000).toISOString().slice(0, 10);
    return isIsoDate(d) ? d : undefined;
  }
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s);
  const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:[T ].*)?$/.exec(s);
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : dmy ? [dmy[3], dmy[2], dmy[1]] : [];
  if (!y) return undefined;
  // Two-digit years: 85 is a birth year, 26 a subscription.
  const year = y.length === 2 ? (Number(y) > 40 ? `19${y}` : `20${y}`) : y;
  const out = `${year}-${m!.padStart(2, "0")}-${d!.padStart(2, "0")}`;
  return isIsoDate(out) ? out : undefined;
}

/** Spreadsheets drop the leading 0 of phone numbers saved as numbers. */
export function importPhone(v: string): string | undefined {
  const s = v.split(/[/,;]| - /)[0].replace(/[^\d+]/g, "");
  if (/^[5-7]\d{8}$/.test(s)) return `0${s}`;
  if (/^212[5-7]\d{8}$/.test(s)) return `+${s}`;
  return /^\+?\d{6,15}$/.test(s) ? s : undefined;
}

function importGender(v: string): "male" | "female" | undefined {
  const s = plain(v);
  if (/^(f|femme|female|w|woman|feminin|fille|انثى|أنثى|امراة|سيدة)$/.test(s)) return "female";
  if (/^(m|h|homme|male|man|masculin|garcon|ذكر|رجل)$/.test(s)) return "male";
  return undefined;
}

/** One line of the file as our fields. `dropped`: values that were there but can't be read. */
export function toImportRow(cells: readonly string[], map: ImportMapping): { row: ImportRow; dropped: ImportField[] } {
  const get = (f: ImportField) => (map[f] === undefined ? "" : (cells[map[f]] ?? "").trim());
  const row: ImportRow = {};
  const dropped: ImportField[] = [];
  const put = (f: Exclude<ImportField, "fullName">, parse: (v: string) => string | undefined) => {
    const raw = get(f);
    if (!raw) return;
    const v = parse(raw);
    if (v) row[f] = v;
    else dropped.push(f);
  };
  const cut = (n: number) => (v: string) => v.slice(0, n);
  const words = get("fullName").split(/\s+/).filter(Boolean);
  put("firstName", cut(60));
  put("lastName", cut(60));
  if (words.length && !row.firstName && !row.lastName) {
    row.firstName = words[0].slice(0, 60);
    row.lastName = words.slice(1).join(" ").slice(0, 60) || undefined;
  }
  // Our members need both: a single name is kept, the other shown as a dash.
  if (row.firstName || row.lastName) {
    row.firstName ??= "–";
    row.lastName ??= "–";
  }
  put("phone", importPhone);
  put("email", (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 254 ? v.toLowerCase() : undefined));
  put("memberNumber", (v) => (/^0*[1-9]\d{0,5}(\.0+)?$/.test(v) ? String(Math.trunc(Number(v))) : undefined));
  put("gender", importGender);
  put("birthDate", importDate);
  put("nationalId", cut(20));
  put("address", cut(200));
  put("notes", cut(1000));
  put("planName", cut(80));
  put("startDate", importDate);
  put("endDate", importDate);
  return { row, dropped };
}

/** Same person: same name and same phone (or no phone on both sides). */
export const importKey = (r: { firstName: string; lastName: string; phone?: string | null }) =>
  `${plain(`${r.firstName} ${r.lastName}`)}|${(r.phone ?? "").replace(/\D/g, "").replace(/^(?:00212|212|0)(?=\d)/, "")}`;
