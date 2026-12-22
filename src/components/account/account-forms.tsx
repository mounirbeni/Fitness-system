"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Field, SubmitButton, useFormAction } from "@/components/forms/form";
import { changePasswordAction, resendVerificationAction, updateAccountAction } from "@/server/actions/auth";

export function AccountNameForm({ name }: { name: string }) {
  const t = useTranslations();
  const { formProps, pending, fieldErrors } = useFormAction(updateAccountAction, { successMessage: t("common.saved") });
  return (
    <form {...formProps} className="grid gap-4">
      <Field label={t("auth.fullName")} name="name" autoComplete="name" required defaultValue={name} error={fieldErrors.name} />
      <SubmitButton pending={pending} className="justify-self-start">
        {t("common.save")}
      </SubmitButton>
    </form>
  );
}

export function ResendVerificationForm() {
  const t = useTranslations();
  const { formProps, pending } = useFormAction(resendVerificationAction, { successMessage: t("account.verifySent") });
  return (
    <form {...formProps}>
      <SubmitButton pending={pending}>{t("account.verifySend")}</SubmitButton>
    </form>
  );
}

export function ChangePasswordForm() {
  const t = useTranslations();
  // A new key empties the fields once the password is changed.
  const [version, setVersion] = useState(0);
  const { formProps, pending, fieldErrors } = useFormAction(changePasswordAction, {
    successMessage: t("account.passwordChanged"),
    onSuccess: () => setVersion((v) => v + 1),
  });
  return (
    <form key={version} {...formProps} className="grid gap-4">
      <Field label={t("account.current")} name="currentPassword" type="password" autoComplete="current-password" required error={fieldErrors.currentPassword} />
      <Field label={t("account.new")} name="newPassword" type="password" autoComplete="new-password" minLength={8} required hint={t("auth.passwordHint")} error={fieldErrors.newPassword} />
      <Field label={t("account.confirm")} name="confirmPassword" type="password" autoComplete="new-password" required error={fieldErrors.confirmPassword} />
      <SubmitButton pending={pending} className="justify-self-start">
        {t("account.change")}
      </SubmitButton>
    </form>
  );
}
