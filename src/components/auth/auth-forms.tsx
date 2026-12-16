"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Field, SubmitButton, useFormAction } from "@/components/forms/form";
import { signInAction, signUpAction } from "@/server/actions/auth";

export function SignInForm({ next }: { next?: string }) {
  const t = useTranslations();
  const { formProps, pending, fieldErrors } = useFormAction(signInAction);
  return (
    <form {...formProps} className="grid gap-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field label={t("auth.email")} name="email" type="email" autoComplete="email" required error={fieldErrors.email} />
      <Field label={t("auth.password")} name="password" type="password" autoComplete="current-password" required error={fieldErrors.password} />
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
