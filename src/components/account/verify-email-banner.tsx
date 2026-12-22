"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MailWarningIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, SubmitButton, useFormAction } from "@/components/forms/form";
import { changeEmailAction, resendVerificationAction } from "@/server/actions/auth";

const SEEN_KEY = "verify-email-seen";

export function VerifyEmailBanner({ email, autoOpen }: { email: string; autoOpen: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState(false);

  // The dialog opens by itself once per browser session; the banner stays until the address is verified.
  useEffect(() => {
    if (!autoOpen) return;
    const timer = setTimeout(() => {
      try {
        if (sessionStorage.getItem(SEEN_KEY)) return;
        sessionStorage.setItem(SEEN_KEY, "1");
      } catch {
        return;
      }
      setOpen(true);
    }, 600);
    return () => clearTimeout(timer);
  }, [autoOpen]);

  // The link usually opens in another tab: update this one when the person comes back to it.
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  const resend = useFormAction(resendVerificationAction, { successMessage: t("auth.verifySent") });

  return (
    <>
      <div className="flex flex-wrap items-center justify-center gap-x-2 border-b bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
        <MailWarningIcon className="size-3.5" />
        {t("auth.verifyBanner")}
        <button type="button" onClick={() => setOpen(true)} className="underline underline-offset-2">
          {t("auth.verifyNow")}
        </button>
      </div>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setChanging(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("auth.verifyAsk")}</DialogTitle>
            <DialogDescription>{t(changing ? "auth.changeEmailDesc" : "auth.verifyAskDesc")}</DialogDescription>
          </DialogHeader>
          {changing ? (
            <ChangeEmailForm onDone={() => setChanging(false)} />
          ) : (
            <div className="grid gap-3">
              <p dir="ltr" className="rounded-lg border bg-muted/40 px-3 py-2 text-center text-sm font-medium break-all">
                {email}
              </p>
              <form {...resend.formProps}>
                <SubmitButton pending={resend.pending} className="w-full">
                  {t("auth.verifySend")}
                </SubmitButton>
              </form>
              <Button type="button" variant="outline" className="h-9 w-full" onClick={() => setChanging(true)}>
                {t("auth.changeEmail")}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function ChangeEmailForm({ onDone }: { onDone: () => void }) {
  const t = useTranslations();
  const { formProps, pending, fieldErrors } = useFormAction(changeEmailAction, { successMessage: t("auth.verifySent"), onSuccess: onDone });
  return (
    <form {...formProps} className="grid gap-3">
      <Field label={t("auth.newEmail")} name="email" type="email" autoComplete="email" required error={fieldErrors.email} />
      <Field label={t("auth.password")} name="password" type="password" autoComplete="current-password" required error={fieldErrors.password} />
      <SubmitButton pending={pending} className="w-full">
        {t("auth.changeEmailSubmit")}
      </SubmitButton>
      <Button type="button" variant="outline" className="h-9 w-full" onClick={onDone}>
        {t("auth.changeEmailBack")}
      </Button>
    </form>
  );
}
