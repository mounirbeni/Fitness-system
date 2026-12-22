import { notFound } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { getFormatter, getTranslations } from "next-intl/server";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { client, payment, subscription } from "@/db/schema/app";
import { getGymContext } from "@/lib/context";
import { formatDh } from "@/lib/money";
import { Logo } from "@/components/brand/logo";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ReceiptPage({ params }: PageProps<"/print/receipt/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const ctx = await getGymContext();
  const [p] = await db
    .select({
      receiptNumber: payment.receiptNumber,
      amount: payment.amount,
      method: payment.method,
      createdAt: payment.createdAt,
      voidedAt: payment.voidedAt,
      note: payment.note,
      clientName: sql<string>`${client.firstName} || ' ' || ${client.lastName}`,
      memberNumber: client.memberNumber,
      planName: subscription.planName,
      startDate: subscription.startDate,
      endDate: subscription.endDate,
      cashier: user.name,
    })
    .from(payment)
    .innerJoin(client, eq(client.id, payment.clientId))
    .leftJoin(subscription, eq(subscription.id, payment.subscriptionId))
    .leftJoin(user, eq(user.id, payment.receivedBy))
    .where(and(eq(payment.id, id), eq(payment.gymId, ctx.gym.id)));
  if (!p) notFound();
  const t = await getTranslations();
  const f = await getFormatter();
  const day = (iso: string) => f.dateTime(new Date(`${iso}T12:00:00Z`), { dateStyle: "medium" });
  const rows: [string, string][] = [
    [t("receipt.member"), `${p.clientName} (#${p.memberNumber})`],
    ...(p.planName ? ([[t("receipt.for"), `${p.planName} · ${day(p.startDate!)} ${t("common.arrow")} ${day(p.endDate!)}`]] as [string, string][]) : []),
    [t("sale.method"), t(`methods.${p.method}`)],
    [t("receipt.cashier"), p.cashier ?? "—"],
    ...(p.note ? ([[t("common.notes"), p.note]] as [string, string][]) : []),
  ];
  return (
    <div className="relative mx-auto max-w-md overflow-hidden rounded-xl border bg-white p-8 shadow-sm print:border-0 print:shadow-none">
      {p.voidedAt ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="-rotate-12 rounded-lg border-4 border-red-600 px-4 py-1 text-4xl font-black uppercase text-red-600/80">{t("payments.voidedLabel")}</span>
        </div>
      ) : null}
      <div className="flex items-start justify-between">
        <div>
          <p className="text-lg font-semibold">{ctx.gym.name}</p>
          <p className="text-xs text-muted-foreground">{[ctx.gym.address, ctx.gym.city].filter(Boolean).join(", ")}</p>
          {ctx.gym.phone ? <p className="text-xs text-muted-foreground"><bdi dir="ltr">{ctx.gym.phone}</bdi></p> : null}
        </div>
        <div className="text-end">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">{t("receipt.title")}</p>
          <p className="text-lg font-semibold tabular">N° {String(p.receiptNumber).padStart(6, "0")}</p>
          <p className="text-xs text-muted-foreground">{f.dateTime(p.createdAt, { dateStyle: "medium", timeStyle: "short", timeZone: ctx.gym.timezone })}</p>
        </div>
      </div>
      <dl className="mt-8 space-y-2.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-end font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 flex items-center justify-between border-t border-dashed pt-4">
        <span className="font-medium">{t("receipt.amount")}</span>
        <span className="text-2xl font-semibold tabular">{formatDh(p.amount)}</span>
      </div>
      <div className="mt-10 flex items-center justify-between text-[10px] text-muted-foreground">
        <span>{t("receipt.thanks")}</span>
        <Logo className="scale-75 opacity-60" />
      </div>
    </div>
  );
}
