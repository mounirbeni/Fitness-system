"use client";

import { useTranslations } from "next-intl";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { updateGymSettingsAction } from "@/server/actions/gym";
import type { GymThemeId } from "@/lib/themes";
import type { ActivityId } from "@/lib/activities";
import { ActivityPicker } from "@/components/activities/activity-picker";
import { Switch } from "@/components/ui/switch";
import Link from "next/link";
import { PaletteIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export function SettingsForm({ gym }: { gym: { name: string; city: string | null; phone: string | null; email: string | null; address: string | null; locale: string; theme: GymThemeId; activities: readonly ActivityId[]; cardQr: boolean; premium: boolean; memberBooking: boolean; autoReminders: boolean; legalName: string | null; ice: string | null; taxId: string | null; tradeRegister: string | null; vatRate: number | null } }) {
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
          <option value="ar">العربية</option>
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
          <p className="text-xs text-muted-foreground">{t("settings.appearanceMoved")}</p>
        </div>
        <Link href="/site#design" className={buttonVariants({ variant: "outline", size: "sm", className: "w-fit" })}>
          <PaletteIcon />
          {t("settings.editColors")}
        </Link>
      </div>
      <div className="grid gap-2 border-t pt-5 sm:col-span-2">
        <p className="text-sm font-medium">{t("settings.memberCard")}</p>
        <label className="flex items-start gap-3 rounded-xl border p-4">
          <Switch name="cardQr" defaultChecked={gym.cardQr} value="on" />
          <span className="grid gap-0.5">
            <span className="cursor-pointer text-sm font-medium">{t("settings.cardQr")}</span>
            <span className="text-xs text-muted-foreground">{t("settings.cardQrHint")}</span>
          </span>
        </label>
        {(gym.premium ? (["memberBooking", "autoReminders"] as const) : []).map((k) => (
          <label key={k} className="flex items-start gap-3 rounded-xl border p-4">
            <Switch name={k} defaultChecked={gym[k]} value="on" />
            <span className="grid gap-0.5">
              <span className="cursor-pointer text-sm font-medium">{t(`settings.${k}`)}</span>
              <span className="text-xs text-muted-foreground">{t(`settings.${k}Hint`)}</span>
            </span>
          </label>
        ))}
      </div>
      {gym.premium ? (
        <div className="grid gap-4 border-t pt-5 sm:col-span-2 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <p className="text-sm font-medium">{t("settings.invoices")}</p>
            <p className="text-xs text-muted-foreground">{t("settings.invoicesHint")}</p>
          </div>
          <Field label={t("settings.legalName")} name="legalName" defaultValue={gym.legalName ?? ""} placeholder={gym.name} maxLength={120} error={fieldErrors.legalName} />
          <Field label="ICE" name="ice" dir="ltr" inputMode="numeric" defaultValue={gym.ice ?? ""} maxLength={20} error={fieldErrors.ice} />
          <Field label={t("settings.taxId")} name="taxId" dir="ltr" defaultValue={gym.taxId ?? ""} maxLength={30} error={fieldErrors.taxId} />
          <Field label={t("settings.tradeRegister")} name="tradeRegister" dir="ltr" defaultValue={gym.tradeRegister ?? ""} maxLength={30} error={fieldErrors.tradeRegister} />
          <Field label={t("settings.vatRate")} name="vatRate" hint={t("settings.vatRateHint")} error={fieldErrors.vatRate}>
            <NativeSelect id="f-vatRate" name="vatRate" defaultValue={gym.vatRate ?? ""}>
              <option value="">{t("settings.noVat")}</option>
              {[20, 14, 10, 7].map((r) => (
                <option key={r} value={r}>
                  {r} %
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
      ) : null}
      <div className="sm:col-span-2">
        <SubmitButton pending={pending}>{t("common.save")}</SubmitButton>
      </div>
    </form>
  );
}
