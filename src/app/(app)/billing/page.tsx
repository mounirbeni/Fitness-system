import { daysUntil } from "@/lib/dates";
import { getFormatter, getTranslations } from "next-intl/server";
import { CheckIcon, ShieldCheckIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePagePermission } from "@/lib/context";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.billing") };
}

export default async function BillingPage() {
  const ctx = await requirePagePermission("billing.manage");
  const t = await getTranslations();
  const f = await getFormatter();
  const g = ctx.gym;
  const daysLeft = daysUntil(g.trialEndsAt);
  const features = ["f1", "f2", "f3", "f4", "f5", "f6"].map((k) => t(`billing.features.${k}`));
  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.billing")} description={t("billing.subtitle")} />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader>
            <CardTitle>{t("billing.status")}</CardTitle>
            <CardDescription>{t(`billing.statuses.${g.billingStatus}`)}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {g.billingStatus === "trialing" ? (
              <>
                <p className="text-4xl font-semibold tabular">{t("billing.daysLeft", { n: daysLeft })}</p>
                <p className="text-sm text-muted-foreground">{t("billing.trialEnds", { date: f.dateTime(g.trialEndsAt, { dateStyle: "long" }) })}</p>
              </>
            ) : g.currentPeriodEnd ? (
              <p className="text-sm text-muted-foreground">{t("billing.renews", { date: f.dateTime(g.currentPeriodEnd, { dateStyle: "long" }) })}</p>
            ) : null}
            <div className="rounded-lg border border-dashed p-4 text-sm">
              <p className="font-medium">{t("billing.paypalSoonTitle")}</p>
              <p className="mt-1 text-muted-foreground">{t("billing.paypalSoonText")}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("billing.included")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {features.map((x) => (
                <li key={x} className="flex gap-2 text-sm">
                  <CheckIcon className="mt-0.5 size-4 shrink-0 text-primary" />
                  {x}
                </li>
              ))}
            </ul>
            <p className="mt-6 flex items-start gap-2 text-xs text-muted-foreground">
              <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-primary" />
              {t("billing.dataSafe")}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
