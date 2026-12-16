"use client";

import { useTranslations } from "next-intl";
import { Field, NativeSelect } from "@/components/forms/form";
import { Textarea } from "@/components/ui/textarea";

export type MemberDefaults = Partial<{
  firstName: string;
  lastName: string;
  gender: string | null;
  phone: string | null;
  email: string | null;
  birthDate: string | null;
  nationalId: string | null;
  address: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  medicalNotes: string | null;
  notes: string | null;
}>;

/** Shared identity/contact/health fields for create & edit. */
export function MemberFields({ errors, defaults = {} }: { errors: Record<string, string>; defaults?: MemberDefaults }) {
  const t = useTranslations();
  const v = (k: keyof MemberDefaults) => defaults[k] ?? "";
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("members.firstName")} name="firstName" required defaultValue={v("firstName")} error={errors.firstName} autoComplete="off" />
        <Field label={t("members.lastName")} name="lastName" required defaultValue={v("lastName")} error={errors.lastName} autoComplete="off" />
        <Field label={t("common.phone")} name="phone" type="tel" placeholder="06 12 34 56 78" defaultValue={v("phone")} error={errors.phone} />
        <Field label={t("common.email")} name="email" type="email" defaultValue={v("email")} error={errors.email} />
        <Field label={t("members.gender")} name="gender" error={errors.gender}>
          <NativeSelect id="f-gender" name="gender" defaultValue={v("gender")}>
            <option value="">—</option>
            <option value="male">{t("members.male")}</option>
            <option value="female">{t("members.female")}</option>
          </NativeSelect>
        </Field>
        <Field label={t("members.birthDate")} name="birthDate" type="date" defaultValue={v("birthDate")} error={errors.birthDate} />
        <Field label={t("members.nationalId")} name="nationalId" placeholder="AB123456" defaultValue={v("nationalId")} error={errors.nationalId} />
        <Field label={t("common.address")} name="address" defaultValue={v("address")} error={errors.address} />
      </div>
      <details className="group rounded-lg border bg-muted/30 p-3 open:bg-background" open={!!(defaults.emergencyName || defaults.medicalNotes || defaults.notes)}>
        <summary className="cursor-pointer select-none text-sm font-medium">{t("members.moreInfo")}</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label={t("members.emergencyName")} name="emergencyName" defaultValue={v("emergencyName")} error={errors.emergencyName} />
          <Field label={t("members.emergencyPhone")} name="emergencyPhone" type="tel" defaultValue={v("emergencyPhone")} error={errors.emergencyPhone} />
          <Field label={t("members.medicalNotes")} name="medicalNotes" className="sm:col-span-2" error={errors.medicalNotes}>
            <Textarea id="f-medicalNotes" name="medicalNotes" rows={2} defaultValue={v("medicalNotes")} placeholder={t("members.medicalPh")} />
          </Field>
          <Field label={t("common.notes")} name="notes" className="sm:col-span-2" error={errors.notes}>
            <Textarea id="f-notes" name="notes" rows={2} defaultValue={v("notes")} />
          </Field>
        </div>
      </details>
    </div>
  );
}
