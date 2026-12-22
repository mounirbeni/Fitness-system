import { getTranslations } from "next-intl/server";
import { csvExport, rangeFrom } from "@/server/export";
import { listExpenses } from "@/server/queries";

export async function GET(req: Request) {
  const t = await getTranslations();
  return csvExport("expenses", async (ctx) => {
    const range = rangeFrom(req, ctx);
    const rows = (await listExpenses(ctx, range)).filter((r) => !r.voidedAt);
    return {
      name: `${ctx.gym.slug}-expenses-${range.from}-${range.to}`,
      header: [t("payments.date"), t("expenses.category"), `${t("payments.amount")} (DH)`, t("common.notes"), t("expenses.addedBy")],
      rows: rows.map((r) => [r.spentOn, t(`expenses.categories.${r.category}`), r.amount / 100, r.note, r.createdByName]),
    };
  });
}
