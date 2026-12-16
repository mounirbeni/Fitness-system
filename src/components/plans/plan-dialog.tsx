"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { PlusIcon, PencilIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { savePlanAction, setPlanActiveAction } from "@/server/actions/plans";
import type { ActivityId } from "@/lib/activities";

export type PlanValues = {
  id: string;
  name: string;
  description: string | null;
  durationValue: number;
  durationUnit: "day" | "week" | "month" | "year";
  price: number;
  activity: ActivityId | null;
  sessionsLimit: number | null;
  accessFrom: string | null;
  accessTo: string | null;
};

export function PlanDialog({
  plan,
  activities,
  defaultActivity,
}: {
  plan?: PlanValues;
  /** Activities the gym offers; the plan can belong to one of them or be general. */
  activities: readonly ActivityId[];
  defaultActivity?: ActivityId | null;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const { formProps, pending, fieldErrors } = useFormAction(savePlanAction, {
    successMessage: t("common.saved"),
    onSuccess: () => setOpen(false),
  });
  return (
    <>
      {plan ? (
        <Button variant="ghost" size="icon-sm" onClick={() => setOpen(true)} aria-label={t("common.edit")}>
          <PencilIcon />
        </Button>
      ) : (
        <Button className="h-9" onClick={() => setOpen(true)}>
          <PlusIcon />
          {t("plans.new")}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{plan ? t("plans.edit") : t("plans.new")}</DialogTitle>
            <DialogDescription>{t("plans.dialogDesc")}</DialogDescription>
          </DialogHeader>
          <form {...formProps} className="grid gap-4">
            {plan ? <input type="hidden" name="id" value={plan.id} /> : null}
            <Field label={t("plans.name")} name="name" required defaultValue={plan?.name} placeholder={t("plans.namePh")} error={fieldErrors.name} />
            <Field label={t("plans.activity")} name="activity" error={fieldErrors.activity} hint={t("activities.planHint")}>
              <NativeSelect id="f-activity" name="activity" defaultValue={plan ? (plan.activity ?? "") : (defaultActivity ?? (activities.length === 1 ? activities[0] : ""))}>
                <option value="">{t("activities.general")}</option>
                {/* Keep a plan's current activity selectable even if the gym no longer lists it. */}
                {[...activities, ...(plan?.activity && !activities.includes(plan.activity) ? [plan.activity] : [])].map((a) => (
                  <option key={a} value={a}>
                    {t(`activities.${a}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("plans.duration")} name="durationValue" type="number" min={1} max={1000} required defaultValue={plan?.durationValue ?? 1} error={fieldErrors.durationValue} />
              <Field label={t("plans.unit")} name="durationUnit" error={fieldErrors.durationUnit}>
                <NativeSelect id="f-durationUnit" name="durationUnit" defaultValue={plan?.durationUnit ?? "month"}>
                  {(["day", "week", "month", "year"] as const).map((u) => (
                    <option key={u} value={u}>
                      {t(`plans.units.${u}`)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("plans.price")} name="price" inputMode="decimal" required defaultValue={plan ? String(plan.price / 100) : ""} error={fieldErrors.price} />
              <Field
                label={t("plans.sessions")}
                name="sessionsLimit"
                type="number"
                min={1}
                defaultValue={plan?.sessionsLimit ?? ""}
                placeholder={t("subs.unlimited")}
                error={fieldErrors.sessionsLimit}
              />
            </div>
            <fieldset className="grid gap-2 rounded-lg border p-3">
              <legend className="px-1 text-xs font-medium text-muted-foreground">{t("plans.accessWindow")}</legend>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t("plans.from")} name="accessFrom" type="time" defaultValue={plan?.accessFrom ?? ""} error={fieldErrors.accessFrom} />
                <Field label={t("plans.to")} name="accessTo" type="time" defaultValue={plan?.accessTo ?? ""} error={fieldErrors.accessTo} />
              </div>
              <p className="text-xs text-muted-foreground">{t("plans.accessHint")}</p>
            </fieldset>
            <Field label={t("plans.description")} name="description" defaultValue={plan?.description ?? ""} error={fieldErrors.description} />
            <DialogFooter>
              <SubmitButton pending={pending}>{t("common.save")}</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PlanActiveSwitch({ id, active }: { id: string; active: boolean }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  return (
    <Switch
      checked={active}
      disabled={pending}
      aria-label={t("plans.active")}
      onCheckedChange={(v) => call(() => setPlanActiveAction({ id, active: v }), { success: v ? t("plans.activated") : t("plans.deactivated") })}
    />
  );
}
