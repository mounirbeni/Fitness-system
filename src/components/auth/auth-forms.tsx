"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Field, SubmitButton, useFormAction } from "@/components/forms/form";
import { forgotPasswordAction, resetPasswordAction, signInAction, signUpAction } from "@/server/actions/auth";

export function SignInForm({ next, canReset }: { next?: string; canReset?: boolean }) {
  const t = useTranslations();
  const { formProps, pending, fieldErrors } = useFormAction(signInAction);
  return (
    <form {...formProps} className="grid gap-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field label={t("auth.email")} name="email" type="email" autoComplete="email" required error={fieldErrors.email} />
      <Field label={t("auth.password")} name="password" type="password" autoComplete="current-password" required error={fieldErrors.password} />
      {canReset ? (
        <Link href="/forgot-password" className="-mt-2 justify-self-end text-sm font-medium text-primary hover:underline">
          {t("auth.forgot")}
        </Link>
      ) : null}
      <SubmitButton pending={pending} className="mt-1 w-full">
        {t("auth.signIn")}
      </SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        {t("auth.noAccount")}{" "}
        <Link href={next ? `/sign-up?next=${encodeURIComponent(next)}` : "/sign-up"} className="font-medium text-primary hover:underline">
          {t("auth.createAccount")}
        </Link>
      </p>
    </form>
  );
}

export function SignUpForm({ next }: { next?: string }) {
  const t = useTranslations();
  const { formProps, pending, fieldErrors } = useFormAction(signUpAction);
  return (
    <form {...formProps} className="grid gap-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field label={t("auth.fullName")} name="name" autoComplete="name" required error={fieldErrors.name} />
      <Field label={t("auth.email")} name="email" type="email" autoComplete="email" required error={fieldErrors.email} />
      <Field
        label={t("auth.password")}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        hint={t("auth.passwordHint")}
        error={fieldErrors.password}
      />
      <SubmitButton pending={pending} className="mt-1 w-full">
        {t("auth.createAccount")}
      </SubmitButton>
      <p className="text-center text-xs text-muted-foreground">{t("auth.trialNote")}</p>
      <p className="text-center text-sm text-muted-foreground">
        {t("auth.haveAccount")}{" "}
        <Link href={next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in"} className="font-medium text-primary hover:underline">
          {t("auth.signIn")}
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const t = useTranslations();
  const [sent, setSent] = useState(false);
  const { formProps, pending, fieldErrors } = useFormAction(forgotPasswordAction, { onSuccess: () => setSent(true) });
  const back = (
    <Link href="/sign-in" className="text-center text-sm font-medium text-primary hover:underline">
      {t("auth.backToSignIn")}
    </Link>
  );
  if (sent) {
    return (
      <div className="grid gap-4">
        <p role="status" className="rounded-lg border bg-muted/40 p-4 text-sm">
          {t("auth.forgotSent")}
        </p>
        {back}
      </div>
    );
  }
  return (
    <form {...formProps} className="grid gap-4">
      <Field label={t("auth.email")} name="email" type="email" autoComplete="email" required error={fieldErrors.email} />
      <SubmitButton pending={pending} className="mt-1 w-full">
        {t("auth.sendLink")}
      </SubmitButton>
      {back}
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations();
  const { state, formProps, pending, fieldErrors } = useFormAction(resetPasswordAction);
  const invalid = state && !state.ok && state.error === "reset_link_invalid";
  return (
    <form {...formProps} className="grid gap-4">
      <input type="hidden" name="token" value={token} />
      <Field label={t("auth.newPassword")} name="newPassword" type="password" autoComplete="new-password" minLength={8} required hint={t("auth.passwordHint")} error={fieldErrors.newPassword} />
      <Field label={t("auth.confirmPassword")} name="confirmPassword" type="password" autoComplete="new-password" required error={fieldErrors.confirmPassword} />
      <SubmitButton pending={pending} className="mt-1 w-full">
        {t("auth.resetSubmit")}
      </SubmitButton>
      {invalid ? (
        <Link href="/forgot-password" className="text-center text-sm font-medium text-primary hover:underline">
          {t("auth.newLink")}
        </Link>
      ) : null}
    </form>
  );
}
