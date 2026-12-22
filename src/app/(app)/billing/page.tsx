import { daysUntil } from "@/lib/dates";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  AlertTriangleIcon,
  BanIcon,
  CheckCircle2Icon,
  CheckIcon,
  ClockIcon,
  CreditCardIcon,
  ExternalLinkIcon,
  ShieldCheckIcon,
  XCircleIcon,
} from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CancelSubscriptionButton, RefreshBillingButton, SubscribeButton } from "@/components/billing/billing-actions";
import { requirePagePermission } from "@/lib/context";
import { PAST_DUE_GRACE_DAYS, subscriptionStartTime } from "@/lib/billing-state";
import { formatDh } from "@/lib/money";
import { currentPlanPrice, paypalEnabled } from "@/lib/paypal";
import { platformPriceMad } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.billing") };
}

const FLASH = {
  success: { icon: CheckCircle2Icon, tone: "border-emerald-200 bg-emerald-50 text-emerald-900" },
  pending: { icon: ClockIcon, tone: "border-amber-200 bg-amber-50 text-amber-900" },
  canceled: { icon: XCircleIcon, tone: "border-border bg-card text-foreground" },
  error: { icon: AlertTriangleIcon, tone: "border-red-200 bg-red-50 text-red-900" },
} as const;

export default async function BillingPage({ searchParams }: PageProps<"/billing">) {
  const ctx = await requirePagePermission("billing.manage");
  const t = await getTranslations();
  const f = await getFormatter();
  const sp = await searchParams;
  const flashKey = typeof sp.paypal === "string" && sp.paypal in FLASH ? (sp.paypal as keyof typeof FLASH) : null;

  const g = ctx.gym;
  const enabled = paypalEnabled();
  const eur = enabled ? await currentPlanPrice() : null;
  const mad = platformPriceMad();
  const now = new Date();
  const day = (d: Date) => f.dateTime(d, { dateStyle: "long" });

  const status = g.billingStatus;
  const subscribed = Boolean(g.paypalSubscriptionId) && (status === "active" || status === "past_due");
  const canSubscribe = enabled && status !== "suspended" && status !== "active";
  const startsAt = subscriptionStartTime(g, now);
  const paidUntil = new Date(Math.max(g.trialEndsAt.getTime(), g.currentPeriodEnd?.getTime() ?? 0));
  const graceEnd = new Date((g.currentPeriodEnd ?? g.trialEndsAt).getTime() + PAST_DUE_GRACE_DAYS * 86_400_000);
  const features = ["f1", "f2", "f3", "f7", "f8", "f4", "f5", "f6"].map((k) => t(`billing.features.${k}`));

  const tone =
    status === "active"
      ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
      : status === "trialing"
        ? "bg-sky-50 text-sky-800 ring-sky-200"
        : status === "past_due"
          ? "bg-amber-50 text-amber-900 ring-amber-200"
          : "bg-red-50 text-red-800 ring-red-200";

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.billing")} description={t("billing.subtitle")} />

      {flashKey ? (
        <div role="status" className={cn("flex items-start gap-3 rounded-xl border p-4 text-sm", FLASH[flashKey].tone)}>
          {(() => {
            const Icon = FLASH[flashKey].icon;
            return <Icon className="mt-0.5 size-5 shrink-0" />;
          })()}
          <div>
            <p className="font-semibold">{t(`billing.flash.${flashKey}Title`)}</p>
            <p className="mt-0.5 opacity-90">{t(`billing.flash.${flashKey}Text`)}</p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr]">
        {/* Current state */}
        <Card>
          <CardHeader>
            <CardDescription className="text-xs font-semibold tracking-wider uppercase">{t("billing.status")}</CardDescription>
            <CardTitle>
              <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ring-1", tone)}>
                {status === "suspended" ? <BanIcon className="size-3.5" /> : null}
                {t(`billing.statuses.${status}`)}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {status === "trialing" ? (
              <div>
                <p className="font-display text-5xl leading-none font-extrabold tabular">{t("billing.daysLeft", { n: daysUntil(g.trialEndsAt) })}</p>
                <p className="mt-2 text-sm text-muted-foreground">{t("billing.trialEnds", { date: day(g.trialEndsAt) })}</p>
              </div>
            ) : null}

            {status === "active" && g.currentPeriodEnd ? (
              <div>
                <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{t("billing.nextPayment")}</p>
                <p className="font-display mt-1 text-4xl leading-none font-extrabold">{day(g.currentPeriodEnd)}</p>
                {g.trialEndsAt > now ? <p className="mt-2 text-sm text-muted-foreground">{t("billing.trialStillRunning", { date: day(g.trialEndsAt) })}</p> : null}
              </div>
            ) : null}

            {status === "past_due" ? (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                <p className="flex items-center gap-2 font-semibold">
                  <AlertTriangleIcon className="size-4" />
                  {t("billing.pastDueTitle")}
                </p>
                <p>{t("billing.pastDueText", { date: day(graceEnd) })}</p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="https://www.paypal.com/myaccount/autopay/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-900 px-3 text-xs font-semibold text-white hover:bg-amber-950"
                  >
                    {t("billing.updateCard")}
                    <ExternalLinkIcon className="size-3.5" />
                  </a>
                  <RefreshBillingButton />
                </div>
              </div>
            ) : null}

            {status === "canceled" ? (
              <p className="text-sm text-muted-foreground">
                {paidUntil > now ? t("billing.canceledUntil", { date: day(paidUntil) }) : t("billing.canceledExpired")}
              </p>
            ) : null}

            {status === "suspended" ? (
              <p className="text-sm text-muted-foreground">{t("billing.suspendedText")}</p>
            ) : null}

            {subscribed ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
                <a
                  href="https://www.paypal.com/myaccount/autopay/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  <CreditCardIcon className="size-4" />
                  {t("billing.manageOnPaypal")}
                </a>
                <CancelSubscriptionButton until={g.currentPeriodEnd && g.currentPeriodEnd > now ? day(g.currentPeriodEnd) : null} />
              </div>
            ) : null}

            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-primary" />
              {t("billing.dataSafe")}
            </p>
          </CardContent>
        </Card>

        {/* Plan */}
        <div className="relative overflow-hidden rounded-xl bg-neutral-950 p-6 text-white ring-1 ring-white/10 sm:p-8">
          <div aria-hidden className="glow-red pointer-events-none absolute -top-24 -end-24 size-72 opacity-60" />
          <div className="relative">
            <p className="text-xs font-semibold tracking-[0.2em] text-red-400 uppercase">{t("billing.planKicker")}</p>
            <h2 className="font-display mt-2 text-3xl leading-none font-extrabold uppercase">MBNFit Pro</h2>

            {mad || eur ? (
              <div className="mt-5">
                {mad ? (
                  <p className="flex items-baseline gap-2">
                    <span className="font-display text-6xl leading-none font-extrabold tabular">{formatDh(mad * 100)}</span>
                    <span className="text-sm text-neutral-400">{t("billing.perMonth")}</span>
                  </p>
                ) : null}
                {eur ? (
                  <p className="mt-2 text-sm text-neutral-400">
                    {t("billing.chargedAs", { amount: f.number(Number(eur.value), { style: "currency", currency: eur.currency }) })}
                  </p>
                ) : null}
              </div>
            ) : null}

            <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {features.map((x) => (
                <li key={x} className="flex gap-2 text-sm text-neutral-200">
                  <CheckIcon className="mt-0.5 size-4 shrink-0 text-red-500" />
                  {x}
                </li>
              ))}
            </ul>

            <div className="mt-8">
              {canSubscribe ? (
                <>
                  <SubscribeButton label={status === "past_due" ? t("billing.payWithOtherCard") : status === "canceled" ? t("billing.resubscribe") : t("billing.subscribePaypal")} />
                  <p className="mt-3 text-center text-xs text-neutral-400">
                    {startsAt ? t("billing.firstChargeOn", { date: day(startsAt) }) : t("billing.firstChargeNow")}
                  </p>
                  <ul className="mt-5 grid gap-2 border-t border-white/10 pt-5 text-xs text-neutral-400 sm:grid-cols-3">
                    <li className="flex gap-1.5">
                      <CreditCardIcon className="size-3.5 shrink-0 text-red-500" />
                      {t("billing.how1")}
                    </li>
                    <li className="flex gap-1.5">
                      <ClockIcon className="size-3.5 shrink-0 text-red-500" />
                      {t("billing.how2")}
                    </li>
                    <li className="flex gap-1.5">
                      <XCircleIcon className="size-3.5 shrink-0 text-red-500" />
                      {t("billing.how3")}
                    </li>
                  </ul>
                </>
              ) : status === "active" ? (
                <p className="flex items-center gap-2 rounded-lg bg-white/5 p-3 text-sm text-neutral-200">
                  <CheckCircle2Icon className="size-4 text-emerald-400" />
                  {t("billing.youAreSubscribed")}
                </p>
              ) : !enabled ? (
                <div className="rounded-lg border border-dashed border-white/20 p-4 text-sm">
                  <p className="font-medium">{t("billing.paypalSoonTitle")}</p>
                  <p className="mt-1 text-neutral-400">{t("billing.paypalSoonText")}</p>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
