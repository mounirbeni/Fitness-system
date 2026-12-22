import { getTranslations } from "next-intl/server";
import { timeIn, todayIn } from "@/lib/dates";
import { csvExport, rangeFrom } from "@/server/export";
import { listPayments } from "@/server/queries";

export async function GET(req: Request) {
  const t = await getTranslations();
  return csvExport("payments", async (ctx) => {
    const tz = ctx.gym.timezone;
    const range = rangeFrom(req, ctx);
    const rows = await listPayments(ctx, { ...range, mineOnly: !ctx.can("payments.readAll"), pageSize: 100_000 });
    return {
      name: `${ctx.gym.slug}-payments-${range.from}-${range.to}`,
      header: [
        t("auditKeys.receiptNumber"),
        t("payments.date"),
        t("members.member"),
        t("sale.method"),
        `${t("payments.amount")} (DH)`,
        t("receipt.cashier"),
        t("common.notes"),
        t("payments.voidedLabel"),
      ],
      rows: rows.map((r) => [
        r.receiptNumber,
        `${todayIn(tz, r.createdAt)} ${timeIn(tz, r.createdAt)}`,
        r.clientName,
        t(`methods.${r.method}`),
        r.amount / 100,
        r.receivedByName,
        r.note,
        r.voidedAt ? r.voidReason : null,
      ]),
    };
  });
}
