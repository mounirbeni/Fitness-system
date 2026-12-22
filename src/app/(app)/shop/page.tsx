import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/page-header";
import { ProductDialog, Till, VoidSaleButton } from "@/components/shop/shop-client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePagePermission } from "@/lib/context";
import { todayIn } from "@/lib/dates";
import { formatDh } from "@/lib/money";
import { cn } from "@/lib/utils";
import { listProducts, listSales, shopTotal } from "@/server/queries/shop";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.shop") };
}

export default async function ShopPage() {
  const ctx = await requirePagePermission("shop.sell");
  const t = await getTranslations();
  const f = await getFormatter();
  const today = todayIn(ctx.gym.timezone);
  const mineOnly = !ctx.can("payments.readAll");
  const [products, sales, day, month] = await Promise.all([
    listProducts(ctx),
    listSales(ctx),
    shopTotal(ctx, { from: today, to: today, mineOnly }),
    shopTotal(ctx, { from: `${today.slice(0, 8)}01`, to: today, mineOnly }),
  ]);
  const canManage = ctx.can("shop.manage") && ctx.writable;
  const canVoid = ctx.can("payments.void") && ctx.writable;
  const visible = canManage ? products : products.filter((p) => p.active);

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.shop")} description={t("shop.subtitle")} actions={canManage ? <ProductDialog /> : null} />
      <Till products={visible} canManage={canManage} canSell={ctx.writable} />
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-baseline justify-between gap-2">
            <span>{t("shop.sales")}</span>
            <span className="text-sm font-normal text-muted-foreground">
              {t("shop.today")} : <span className="font-medium text-foreground tabular">{formatDh(day)}</span> · {t("shop.month")} :{" "}
              <span className="font-medium text-foreground tabular">{formatDh(month)}</span>
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {sales.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("shop.noSales")}</p>
          ) : (
            <ul className="divide-y">
              {sales.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <div className={cn("min-w-0 flex-1", s.voidedAt && "line-through opacity-60")}>
                    <p className="font-medium break-words">{s.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}</p>
                    <p className="text-xs text-muted-foreground">
                      #{s.receiptNumber} · {f.dateTime(s.createdAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: ctx.gym.timezone })} ·{" "}
                      {t(`methods.${s.method}`)}
                      {s.sellerName ? ` · ${s.sellerName}` : ""}
                    </p>
                  </div>
                  {s.voidedAt ? <span className="max-w-32 truncate text-xs text-red-700" title={s.voidReason ?? undefined}>{s.voidReason}</span> : null}
                  <span className={cn("font-semibold tabular", s.voidedAt && "line-through opacity-60")}>{formatDh(s.amount)}</span>
                  {/* A counted register can't change, so its sales can't be voided. */}
                  {canVoid && !s.voidedAt && !s.cashClosed ? <VoidSaleButton id={s.id} receiptNumber={s.receiptNumber} amount={s.amount} /> : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
