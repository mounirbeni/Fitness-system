import { cache } from "react";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getFormatter, getTranslations } from "next-intl/server";
import { db } from "@/db";
import { invoice, payment, type InvoiceParty } from "@/db/schema/app";
import { requirePagePermission } from "@/lib/context";
import { invoiceNumber, splitVat } from "@/lib/invoice";
import { formatDh } from "@/lib/money";
import { idSchema } from "@/lib/validation";

const getInvoice = cache(async (id: string) => {
  if (!idSchema.safeParse(id).success) return null;
  const ctx = await requirePagePermission("payments.create");
  const [row] = await db
    .select({ invoice, method: payment.method, voidedAt: payment.voidedAt, receivedBy: payment.receivedBy })
    .from(invoice)
    .innerJoin(payment, eq(payment.id, invoice.paymentId))
    .where(and(eq(invoice.id, id), eq(invoice.gymId, ctx.gym.id)));
  return row && (ctx.can("payments.readAll") || row.receivedBy === ctx.user.id) ? row : null;
});

/** The title is the file name proposed by "Save as PDF". */
export async function generateMetadata({ params }: PageProps<"/print/invoice/[id]">) {
  const row = await getInvoice((await params).id);
  const t = await getTranslations();
  return { title: { absolute: row ? `${t("invoice.title")} ${invoiceNumber(row.invoice.year, row.invoice.number)}` : t("invoice.title") } };
}

export default async function InvoicePage({ params }: PageProps<"/print/invoice/[id]">) {
  const row = await getInvoice((await params).id);
  if (!row) notFound();
  const t = await getTranslations();
  const f = await getFormatter();
  const { invoice: inv } = row;
  const day = (iso: string) => f.dateTime(new Date(`${iso}T12:00:00Z`), { dateStyle: "long", timeZone: "UTC" });
  const { net, vat } = splitVat(inv.amount, inv.vatRate);
  const party = (p: InvoiceParty) => (
    <>
      <p className="font-semibold break-words">{p.name}</p>
      <div className="space-y-0.5 text-xs text-muted-foreground">
        {p.address ? <p className="break-words">{p.address}</p> : null}
        {p.phone ? <p><bdi dir="ltr">{p.phone}</bdi></p> : null}
        {p.ice ? <p>ICE: <bdi dir="ltr">{p.ice}</bdi></p> : null}
        {p.taxId ? <p>{t("settings.taxId")}: <bdi dir="ltr">{p.taxId}</bdi></p> : null}
        {p.tradeRegister ? <p>{t("settings.tradeRegister")}: <bdi dir="ltr">{p.tradeRegister}</bdi></p> : null}
      </div>
    </>
  );
  return (
    <div className="relative mx-auto max-w-2xl overflow-hidden rounded-xl border bg-white p-6 text-neutral-900 shadow-sm sm:p-10 print:max-w-none print:border-0 print:p-10 print:shadow-none">
      {row.voidedAt ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="-rotate-12 rounded-lg border-4 border-red-600 px-4 py-1 text-4xl font-black uppercase text-red-600/80">{t("payments.voidedLabel")}</span>
        </div>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0">{party(inv.seller)}</div>
        <div className="text-end">
          <h1 className="text-xl font-semibold">{t("invoice.title")}</h1>
          <p className="font-medium tabular">
            <bdi dir="ltr">N° {invoiceNumber(inv.year, inv.number)}</bdi>
          </p>
          <p className="text-xs text-muted-foreground">{day(inv.issuedOn)}</p>
        </div>
      </div>
      <div className="mt-8">
        <p className="mb-1 text-xs text-muted-foreground">{t("invoice.billedTo")}</p>
        {party(inv.buyer)}
      </div>
      <table className="mt-8 w-full text-sm">
        <thead className="border-b text-xs text-muted-foreground">
          <tr>
            <th className="py-2 text-start font-medium">{t("invoice.item")}</th>
            <th className="py-2 text-end font-medium">{t(inv.vatRate ? "invoice.net" : "payments.amount")}</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b">
            <td className="py-3 pe-4">
              <p className="font-medium break-words">{inv.label || t("invoice.service")}</p>
              {inv.periodStart && inv.periodEnd ? (
                <p className="text-xs text-muted-foreground">
                  {day(inv.periodStart)} {t("common.arrow")} {day(inv.periodEnd)}
                </p>
              ) : null}
            </td>
            <td className="py-3 text-end tabular whitespace-nowrap">{formatDh(net)}</td>
          </tr>
        </tbody>
      </table>
      <dl className="ms-auto mt-4 max-w-72 space-y-1.5 text-sm">
        {inv.vatRate ? (
          <>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t("invoice.net")}</dt>
              <dd className="tabular">{formatDh(net)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t("invoice.vat", { rate: inv.vatRate })}</dt>
              <dd className="tabular">{formatDh(vat)}</dd>
            </div>
          </>
        ) : null}
        <div className="flex justify-between gap-4 border-t pt-2 text-base font-semibold">
          <dt>{t(inv.vatRate ? "invoice.gross" : "sale.total")}</dt>
          <dd className="tabular">{formatDh(inv.amount)}</dd>
        </div>
      </dl>
      <p className="mt-8 text-xs text-muted-foreground">{t("invoice.paidBy", { method: t(`methods.${row.method}`) })}</p>
    </div>
  );
}
