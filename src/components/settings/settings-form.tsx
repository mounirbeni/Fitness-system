"use client";

import { useTranslations } from "next-intl";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { updateGymSettingsAction } from "@/server/actions/gym";
import type { GymThemeId } from "@/lib/themes";
import type { ActivityId } from "@/lib/activities";
import { ActivityPicker } from "@/components/activities/activity-picker";
import { ThemePicker } from "./theme-picker";

export function SettingsForm({ gym }: { gym: { name: string; city: string | null; phone: string | null; email: string | null; address: string | null; locale: string; theme: GymThemeId; activities: readonly ActivityId[] } }) {
  const t = useTranslations();
  const { formProps, pending, fieldErrors } = useFormAction(updateGymSettingsAction, { successMessage: t("common.saved") });
  return (
    <form {...formProps} className="grid max-w-2xl gap-4 sm:grid-cols-2">
      <Field label={t("onboarding.gymName")} name="name" required defaultValue={gym.name} error={fieldErrors.name} className="sm:col-span-2" />
      <Field label={t("common.city")} name="city" defaultValue={gym.city ?? ""} error={fieldErrors.city} />
      <Field label={t("common.phone")} name="phone" defaultValue={gym.phone ?? ""} error={fieldErrors.phone} />
      <Field label={t("common.email")} name="email" type="email" defaultValue={gym.email ?? ""} error={fieldErrors.email} />
      <Field label={t("settings.language")} name="locale" error={fieldErrors.locale}>
        <NativeSelect id="f-locale" name="locale" defaultValue={gym.locale}>
          <option value="fr">Français</option>
          <option value="en">English</option>
        </NativeSelect>
      </Field>
      <Field label={t("common.address")} name="address" defaultValue={gym.address ?? ""} error={fieldErrors.address} className="sm:col-span-2" hint={t("settings.addressHint")} />
      <div className="grid gap-2 border-t pt-5 sm:col-span-2">
        <div>
          <p className="text-sm font-medium">{t("activities.title")}</p>
          <p className="text-xs text-muted-foreground">{t("activities.settingsHint")}</p>
        </div>
        <ActivityPicker defaultValue={gym.activities} error={fieldErrors.activities} />
      </div>
      <div className="grid gap-2 border-t pt-5 sm:col-span-2">
        <div>
          <p className="text-sm font-medium">{t("settings.appearance")}</p>
          <p className="text-xs text-muted-foreground">{t("settings.appearanceDesc")}</p>
        </div>
        <ThemePicker defaultValue={gym.theme} livePreview />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton pending={pending}>{t("common.save")}</SubmitButton>
      </div>
    </form>
  );
}
