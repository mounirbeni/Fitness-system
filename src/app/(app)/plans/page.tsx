import { getTranslations } from "next-intl/server";
import { ClockIcon, RepeatIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { PlanActiveSwitch, PlanDialog } from "@/components/plans/plan-dialog";
import { getGymContext } from "@/lib/context";
import { formatDh } from "@/lib/money";
import { cn } from "@/lib/utils";
import { listPlans } from "@/server/queries";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.plans") };
}

export default async function PlansPage() {
  const ctx = await getGymContext();
  const t = await getTranslations();
  const plans = await listPlans(ctx);
  const canWrite = ctx.can("plans.write");
  return (
    <div>
      <PageHeader title={t("nav.plans")} description={t("plans.subtitle")} actions={canWrite ? <PlanDialog /> : null} />
      {plans.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center text-sm text-muted-foreground">{t("plans.empty")}</CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => (
            <Card key={p.id} className={cn("relative", !p.active && "opacity-60")}>
              <CardContent className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-sm text-muted-foreground">{t(`plans.durationLabel.${p.durationUnit}`, { n: p.durationValue })}</p>
                  </div>
                  {canWrite ? (
                    <div className="flex items-center gap-1">
                      <PlanDialog plan={p} />
                      <PlanActiveSwitch id={p.id} active={p.active} />
                    </div>
                  ) : null}
                </div>
                <p className="text-3xl font-semibold tracking-tight tabular">{formatDh(p.price)}</p>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1">
                    <RepeatIcon className="size-3" />
                    {p.sessionsLimit ? t("plans.sessionsN", { n: p.sessionsLimit }) : t("subs.unlimited")}
                  </span>
                  {p.accessFrom && p.accessTo ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1">
                      <ClockIcon className="size-3" />
                      {p.accessFrom} – {p.accessTo}
                    </span>
                  ) : null}
                  <span className="rounded-full bg-primary/10 px-2 py-1 text-primary">{t("plans.sold", { n: p.soldCount })}</span>
                </div>
                {p.description ? <p className="text-sm text-muted-foreground">{p.description}</p> : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
