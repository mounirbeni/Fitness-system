"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CheckCircle2Icon, FileSpreadsheetIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NativeSelect, useErrorMessage } from "@/components/forms/form";
import { safeAction } from "@/components/forms/safe-action";
import { guessMapping, IMPORT_BATCH, IMPORT_FIELDS, MAX_IMPORT_ROWS, toImportRow, type ImportField, type ImportMapping, type ImportRow } from "@/lib/import-members";
import { readSpreadsheet, SpreadsheetError } from "@/lib/spreadsheet";
import { importMembersAction, type ImportResult } from "@/server/actions/import";

const PREVIEW: readonly (keyof ImportRow)[] = ["firstName", "lastName", "phone", "planName", "endDate"];

/** The file is read here, in the browser: only the chosen columns are sent. */
export function ImportMembers() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; headers: string[]; rows: string[][] } | null>(null);
  const [mapping, setMapping] = useState<ImportMapping>({});
  const [reading, setReading] = useState(false);
  const [sent, setSent] = useState<number | null>(null);
  const [result, setResult] = useState<(ImportResult & { unnamed: number }) | null>(null);

  const parsed = useMemo(() => (file ? file.rows.map((r) => toImportRow(r, mapping)) : []), [file, mapping]);
  const ready = useMemo(() => parsed.filter((p) => p.row.firstName).map((p) => p.row), [parsed]);
  const dropped = useMemo(() => {
    const n: Partial<Record<ImportField, number>> = {};
    for (const p of parsed) if (p.row.firstName) for (const d of p.dropped) n[d] = (n[d] ?? 0) + 1;
    return Object.entries(n) as [ImportField, number][];
  }, [parsed]);
  const unnamed = parsed.length - ready.length;

  async function open(f: File | undefined) {
    if (!f) return;
    setReading(true);
    setResult(null);
    try {
      const [headers, ...rows] = await readSpreadsheet(new Uint8Array(await f.arrayBuffer()));
      if (!headers || !rows.length) return void toast.error(t("import.errors.empty"));
      if (rows.length > MAX_IMPORT_ROWS) return void toast.error(t("import.errors.too_many", { max: MAX_IMPORT_ROWS }));
      setFile({ name: f.name, headers, rows });
      setMapping(guessMapping(headers));
    } catch (e) {
      toast.error(t(`import.errors.${e instanceof SpreadsheetError ? e.code : "unreadable"}`));
    } finally {
      setReading(false);
      if (input.current) input.current.value = "";
    }
  }

  async function send() {
    const sum = { added: 0, duplicates: 0, subscriptions: 0, renumbered: 0 };
    setSent(0);
    for (let i = 0; i < ready.length; i += IMPORT_BATCH) {
      const rows = ready.slice(i, i + IMPORT_BATCH);
      const res = await safeAction(() => importMembersAction({ rows }));
      if (!res.ok) {
        // What went through stays. Starting again skips it.
        toast.error(`${errorMessage(res)} ${t("import.resume", { n: sum.added })}`, { duration: 12_000 });
        setSent(null);
        return;
      }
      for (const k of Object.keys(sum) as (keyof typeof sum)[]) sum[k] += res.data![k];
      setSent(Math.min(ready.length, i + IMPORT_BATCH));
    }
    setSent(null);
    setFile(null);
    setResult({ ...sum, unnamed });
  }

  const picker = <input ref={input} type="file" accept=".xlsx,.csv,.txt,text/csv" className="sr-only" aria-label={t("import.choose")} onChange={(e) => open(e.target.files?.[0])} />;

  if (result) {
    return (
      <Card className="items-center gap-4 p-8 text-center">
        {picker}
        <CheckCircle2Icon className="size-10 text-emerald-600" />
        <p className="text-lg font-semibold">{t("import.done", { n: result.added })}</p>
        <ul className="space-y-1 text-sm text-muted-foreground">
          <li>{t("import.doneSubs", { n: result.subscriptions })}</li>
          {result.duplicates ? <li>{t("import.doneDuplicates", { n: result.duplicates })}</li> : null}
          {result.renumbered ? <li>{t("import.doneRenumbered", { n: result.renumbered })}</li> : null}
          {result.unnamed ? <li>{t("import.unnamed", { n: result.unnamed })}</li> : null}
        </ul>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/members" className={buttonVariants({ className: "h-9" })}>
            {t("import.seeMembers")}
          </Link>
          <Button variant="outline" className="h-9" onClick={() => setResult(null)}>
            {t("import.another")}
          </Button>
        </div>
      </Card>
    );
  }

  if (!file) {
    return (
      <Card className="gap-5 p-6 sm:p-8">
        {picker}
        <div
          className="grid justify-items-center gap-3 rounded-xl border border-dashed p-8 text-center"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void open(e.dataTransfer.files[0]);
          }}
        >
          <FileSpreadsheetIcon className="size-10 text-muted-foreground" />
          <Button className="h-10" disabled={reading} onClick={() => input.current?.click()}>
            {reading ? <Loader2Icon className="animate-spin" /> : null}
            {t("import.choose")}
          </Button>
          <p className="text-xs text-muted-foreground">{t("import.formats", { max: MAX_IMPORT_ROWS })}</p>
        </div>
        <ul className="list-disc space-y-1.5 ps-5 text-sm text-muted-foreground">
          <li>{t("import.tip1")}</li>
          <li>{t("import.tip2")}</li>
          <li>{t("import.tip3")}</li>
        </ul>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {picker}
      <Card className="gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 text-sm font-medium break-all">
            <bdi>{file.name}</bdi>
          </p>
          <Button variant="outline" size="sm" disabled={sent !== null} onClick={() => input.current?.click()}>
            {t("import.change")}
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">{t("import.match")}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {IMPORT_FIELDS.map((field) => (
            <label key={field} className="grid gap-1.5 text-sm">
              <span className="font-medium">{t(`import.fields.${field}`)}</span>
              <NativeSelect
                value={mapping[field] ?? ""}
                disabled={sent !== null}
                onChange={(e) => {
                  const v = e.target.value;
                  setMapping((m) => ({ ...m, [field]: v === "" ? undefined : Number(v) }));
                }}
              >
                <option value="">{t("import.none")}</option>
                {file.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || t("import.column", { n: i + 1 })}
                  </option>
                ))}
              </NativeSelect>
            </label>
          ))}
        </div>
      </Card>
      <Card className="gap-0 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
            <tr>
              {PREVIEW.map((k) => (
                <th key={k} className="px-4 py-2.5 text-start font-medium whitespace-nowrap">
                  {t(`import.fields.${k as ImportField}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {ready.slice(0, 5).map((r, i) => (
              <tr key={i}>
                {PREVIEW.map((k) => (
                  <td key={k} className="px-4 py-2 whitespace-nowrap">
                    <bdi>{r[k] ?? "—"}</bdi>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {unnamed || dropped.length ? (
        <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {unnamed ? <li>{t("import.unnamed", { n: unnamed })}</li> : null}
          {dropped.map(([field, n]) => (
            <li key={field}>{t("import.dropped", { field: t(`import.fields.${field}`), n })}</li>
          ))}
        </ul>
      ) : null}
      <Button className="h-10" disabled={!ready.length || sent !== null} onClick={send}>
        {sent !== null ? <Loader2Icon className="animate-spin" /> : null}
        {sent !== null ? t("import.progress", { n: sent, total: ready.length }) : t("import.start", { n: ready.length })}
      </Button>
    </div>
  );
}
