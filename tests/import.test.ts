import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { guessMapping, importDate, importKey, importPhone, toImportRow } from "@/lib/import-members";
import { parseCsv, readSpreadsheet } from "@/lib/spreadsheet";

/** A zip as Excel writes it (compressed entries, central directory at the end). */
function zip(files: Record<string, string>, stored = false) {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text);
    const data = stored ? raw : deflateRawSync(raw);
    const n = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt16LE(n.length, 26);
    parts.push(local, n, data);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(stored ? 0 : 8, 10);
    c.writeUInt32LE(data.length, 20);
    c.writeUInt32LE(raw.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(at, 42);
    central.push(c, n);
    at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, dir, end]));
}

const book = {
  "xl/workbook.xml": `<workbook><sheets><sheet name="Membres" sheetId="1" r:id="rId3"/></sheets></workbook>`,
  "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId3" Target="worksheets/sheet7.xml"/></Relationships>`,
  "xl/sharedStrings.xml": `<sst><si><t>Nom</t></si><si><t>T&#233;l&amp;GSM</t></si><si><r><t>Ben </t></r><r><t xml:space="preserve">Ali</t></r></si></sst>`,
  "xl/worksheets/sheet7.xml": `<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"/><row r="3"><c r="A3" s="1" t="s"><v>2</v></c><c r="B3" s="2"/><c r="C3"><v>6.12345678E8</v></c><c r="D3" t="inlineStr"><is><t>x</t></is></c></row></sheetData></worksheet>`,
};

describe("reading files", () => {
  it.each([false, true])("reads an Excel sheet (stored: %s)", async (stored) => {
    expect(await readSpreadsheet(zip(book, stored))).toEqual([
      ["Nom", "", "Tél&GSM"],
      ["Ben Ali", "", "612345678", "x"],
    ]);
  });
  it("refuses old .xls files, other zips and broken files", async () => {
    await expect(readSpreadsheet(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).rejects.toMatchObject({ code: "unsupported" });
    await expect(readSpreadsheet(zip({ "a.txt": "x" }))).rejects.toMatchObject({ code: "unsupported" });
    await expect(readSpreadsheet(zip(book).subarray(0, 300))).rejects.toMatchObject({ code: "unreadable" });
  });
  it("reads CSV with either separator, quotes and Windows accents", async () => {
    expect(parseCsv('\uFEFFNom;Note\r\n"Ali; B";"dit ""x""\nligne 2"')).toEqual([["Nom", "Note"], ["Ali; B", 'dit "x"\nligne 2']]);
    expect(parseCsv("a,b\n1,2")).toEqual([["a", "b"], ["1", "2"]]);
    expect(await readSpreadsheet(new Uint8Array(Buffer.from("Pr\xe9nom;Nom\nZo\xe9;X\n", "latin1")))).toEqual([["Prénom", "Nom"], ["Zoé", "X"]]);
  });
});

describe("matching columns", () => {
  it("recognises French, English and Arabic headers", () => {
    expect(guessMapping(["N°", "Nom", "Prénom", "Téléphone", "Date d'expiration", "Abonnement"])).toEqual({ memberNumber: 0, lastName: 1, firstName: 2, phone: 3, endDate: 4, planName: 5 });
    expect(guessMapping(["Member ID", "Full Name", "Mobile", "E-mail", "Start date", "End date", "Membership"])).toEqual({ memberNumber: 0, fullName: 1, phone: 2, email: 3, startDate: 4, endDate: 5, planName: 6 });
    expect(guessMapping(["الاسم الكامل", "رقم الهاتف", "نوع الاشتراك", "تاريخ الانتهاء"])).toEqual({ fullName: 0, phone: 1, planName: 2, endDate: 3 });
    expect(guessMapping(["Nom et prénom", "Tél"])).toEqual({ fullName: 0, phone: 1 });
    expect(guessMapping(["Date de naissance", "Date fin", "Numéro de téléphone"])).toEqual({ birthDate: 0, endDate: 1, phone: 2 });
  });
  it("reads dates day first, ISO and Excel numbers", () => {
    expect(importDate("05/02/2026")).toBe("2026-02-05");
    expect(importDate("5.2.26")).toBe("2026-02-05");
    expect(importDate("12/03/85")).toBe("1985-03-12");
    expect(importDate("2026-02-05 00:00:00")).toBe("2026-02-05");
    expect(importDate("46058")).toBe("2026-02-05");
    expect(importDate("31/02/2026")).toBeUndefined();
    expect(importDate("illimité")).toBeUndefined();
  });
  it("restores the 0 spreadsheets drop from phone numbers", () => {
    expect(importPhone("612345678")).toBe("0612345678");
    expect(importPhone("06 12-34.56 78")).toBe("0612345678");
    expect(importPhone("212612345678")).toBe("+212612345678");
    expect(importPhone("0612345678 / 0522000000")).toBe("0612345678");
    expect(importPhone("aucun")).toBeUndefined();
  });
  it("builds a member and reports what it can't read", () => {
    const map = guessMapping(["Nom complet", "Tél", "Email", "Fin"]);
    expect(toImportRow(["Sara El Idrissi", "612345678", "pas d'email", "demain"], map)).toEqual({ row: { firstName: "Sara", lastName: "El Idrissi", phone: "0612345678" }, dropped: ["email", "endDate"] });
    expect(toImportRow(["Sara"], map).row).toEqual({ firstName: "Sara", lastName: "–" });
    expect(toImportRow(["", "612345678"], map).row.firstName).toBeUndefined();
  });
  it("recognises the same person whatever the writing", () => {
    expect(importKey({ firstName: "Zoé", lastName: "BENALI", phone: "+212612345678" })).toBe(importKey({ firstName: "zoe", lastName: "Benali", phone: "0612345678" }));
    expect(importKey({ firstName: "Zoé", lastName: "Benali", phone: null })).not.toBe(importKey({ firstName: "Zoé", lastName: "Benali", phone: "0612345678" }));
  });
});
