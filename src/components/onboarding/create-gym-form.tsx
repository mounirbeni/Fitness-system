"use client";

import { useTranslations } from "next-intl";
import { Field, SubmitButton, useFormAction } from "@/components/forms/form";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { createGymAction } from "@/server/actions/gym";
import { ThemePicker } from "@/components/settings/theme-picker";
import { DEFAULT_GYM_THEME } from "@/lib/themes";
import { ActivityPicker } from "@/components/activities/activity-picker";

export function CreateGymForm() {
  const t = useTranslations();
  const { formProps, pending, fieldErrors } = useFormAction(createGymAction);
  return (
    <form {...formProps} className="grid gap-4">
      <Field label={t("onboarding.gymName")} name="name" placeholder={t("onboarding.gymNamePh")} required autoFocus error={fieldErrors.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("common.city")} name="city" placeholder="Casablanca" error={fieldErrors.city} />
        <Field label={t("common.phone")} name="phone" type="tel" placeholder="06 12 34 56 78" error={fieldErrors.phone} />
      </div>
      <div className="grid gap-2">
        <div>
          <p className="text-sm font-medium">{t("activities.title")}</p>
          <p className="text-xs text-muted-foreground">{t("activities.onboardingHint")}</p>
        </div>
        <ActivityPicker narrow defaultValue={["bodybuilding"]} error={fieldErrors.activities} />
      </div>
      <div className="grid gap-2">
        <div>
          <p className="text-sm font-medium">{t("onboarding.theme")}</p>
          <p className="text-xs text-muted-foreground">{t("onboarding.themeHint")}</p>
        </div>
        <ThemePicker defaultValue={DEFAULT_GYM_THEME} livePreview />
      </div>
      <label className="flex items-start gap-3 rounded-lg border bg-muted/40 p-3">
        <Switch name="starterPlans" defaultChecked value="on" />
        <span className="grid gap-0.5">
          <Label className="cursor-pointer">{t("onboarding.starterPlans")}</Label>
          <span className="text-xs text-muted-foreground">{t("onboarding.starterPlansHint")}</span>
        </span>
      </label>
      <SubmitButton pending={pending} className="mt-2 w-full">
        {t("onboarding.create")}
      </SubmitButton>
    </form>
  );
}
