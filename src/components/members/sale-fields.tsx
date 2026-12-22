"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Field, NativeSelect } from "@/components/forms/form";
import { formatDh, parseDh } from "@/lib/money";
import { periodEnd } from "@/lib/dates";
import type { DurationUnit } from "@/db/schema/app";
import { cn } from "@/lib/utils";
import { groupPlansByActivity, type ActivityId } from "@/lib/activities";

export type PlanOption = {
  id: string;
  name: string;
  price: number;
  durationValue: number;
  durationUnit: DurationUnit;
  sessionsLimit: number | null;
  activity?: ActivityId | null;
};


export const PAYMENT_METHOD_KEYS = ["cash", "card", "transfer", "cheque", "other"] as const;

/** Plan + start date + discount + first payment. Used when selling or renewing. */
export function SaleFields({
  plans,
  errors,
  defaultStart,
  canDiscount,
  optional = false,
  defaultPlanId = "",
}: {
  plans: PlanOption[];
  errors: Record<string, string>;
  defaultStart: string;
  canDiscount: boolean;
  optional?: boolean;
  /** Plan already wanted, e.g. by a prospect. */
  defaultPlanId?: string;
}) {
  const t = useTranslations();
  const f = useFormatter();
  const [planId, setPlanId] = useState(plans.some((p) => p.id === defaultPlanId) ? defaultPlanId : optional ? "" : (plans[0]?.id ?? ""));
  const [start, setStart] = useState(defaultStart);
  const [discount, setDiscount] = useState("");
  const [paid, setPaid] = useState<string | null>(null);
  const plan = plans.find((p) => p.id === planId);
  const discountCents = parseDh(discount) ?? 0;
  const total = plan ? Math.max(0, plan.price - discountCents) : 0;
  const paidValue = paid ?? (plan ? String(total / 100) : "");
  const paidCents = parseDh(paidValue) ?? 0;
  const end = useMemo(() => (plan && start ? periodEnd(start, plan.durationValue, plan.durationUnit) : null), [plan, start]);
  const remaining = Math.max(0, total - paidCents);

  return (
    <div className="grid gap-4">
      <Field label={t("sale.plan")} name="planId" error={errors.planId}>
        <NativeSelect
          id="f-planId"
          name="planId"
          value={planId}
          onChange={(e) => {
            setPlanId(e.target.value);
            setPaid(null);
          }}
        >
          {optional ? <option value="">{t("sale.noPlan")}</option> : null}
          {(() => {
            const groups = groupPlansByActivity(plans);
            const option = (p: PlanOption) => (
              <option key={p.id} value={p.id}>
                {p.name} — {formatDh(p.price)}
              </option>
            );
            // A single group needs no headings.
            if (groups.length <= 1) return plans.map(option);
            return groups.map((g) => (
              <optgroup key={g.key ?? "general"} label={t(g.key ? `activities.${g.key}` : "activities.general")}>
                {g.plans.map(option)}
              </optgroup>
            ));
          })()}
        </NativeSelect>
      </Field>

      {plan ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("sale.startDate")} name="startDate" type="date" value={start} onChange={(e) => setStart(e.target.value)} error={errors.startDate} />
            {canDiscount ? (
              <Field
                label={t("sale.discount")}
                name="discount"
                inputMode="decimal"
                placeholder="0"
                value={discount}
                onChange={(e) => {
                  setDiscount(e.target.value);
                  setPaid(null);
                }}
                error={errors.discount}
                hint={t("sale.discountHint")}
              />
            ) : null}
            <Field
              label={t("sale.amountPaid")}
              name="amountPaid"
              inputMode="decimal"
              value={paidValue}
              onChange={(e) => setPaid(e.target.value)}
              error={errors.amountPaid}
            />
            <Field label={t("sale.method")} name="method" error={errors.method}>
              <NativeSelect id="f-method" name="method" defaultValue="cash">
                {PAYMENT_METHOD_KEYS.map((m) => (
                  <option key={m} value={m}>
                    {t(`methods.${m}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid gap-1 rounded-lg bg-muted/50 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("sale.period")}</span>
              <span className="font-medium">
                {end
                  ? `${f.dateTime(new Date(`${start}T12:00:00Z`), { day: "numeric", month: "short" })} ${t("common.arrow")} ${f.dateTime(new Date(`${end}T12:00:00Z`), { day: "numeric", month: "short", year: "numeric" })}`
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("sale.total")}</span>
              <span className="font-semibold tabular">{formatDh(total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("sale.remaining")}</span>
              <span className={cn("font-semibold tabular", remaining > 0 ? "text-amber-700" : "text-emerald-700")}>{formatDh(remaining)}</span>
            </div>
            {paidCents > total ? (
              <p role="alert" className="mt-1 text-xs font-medium text-destructive">
                {t("sale.overpaid", { amount: formatDh(total) })}
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
