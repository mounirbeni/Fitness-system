"use client";

import { useTranslations } from "next-intl";
import { CheckCircle2Icon } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { QUOTE_SIZES } from "@/db/schema/support";
import { requestQuoteAction } from "@/server/actions/quote";

export function QuoteForm() {
  const t = useTranslations();
  const { state, formProps, pending, fieldErrors } = useFormAction(requestQuoteAction);
  if (state?.ok) {
    return (
      <div role="status" className="space-y-2 py-10 text-center">
        <CheckCircle2Icon className="mx-auto size-12 text-emerald-600" />
        <p className="text-lg font-semibold">{t("quote.sent")}</p>
        <p className="text-sm text-muted-foreground">{t("quote.sentText")}</p>
      </div>
    );
  }
  return (
    <form {...formProps} className="grid gap-4">
      <Field label={t("quote.name")} name="name" required maxLength={80} autoComplete="name" error={fieldErrors.name} />
      <Field label={t("quote.gym")} name="gymName" required maxLength={80} autoComplete="organization" error={fieldErrors.gymName} />
      <Field label={t("quote.phone")} name="phone" type="tel" required autoComplete="tel" error={fieldErrors.phone} />
      <Field label={t("quote.members")} name="size" error={fieldErrors.size}>
        <NativeSelect id="f-size" name="size" defaultValue="m">
          {QUOTE_SIZES.map((s) => (
            <option key={s} value={s}>
              {t(`quote.sizes.${s}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t("quote.message")} name="message" error={fieldErrors.message}>
        <Textarea id="f-message" name="message" rows={3} maxLength={1000} placeholder={t("quote.messagePh")} />
      </Field>
      {/* Trap for bots: hidden from people and screen readers. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <SubmitButton pending={pending} className="h-10 w-full">
        {t("quote.send")}
      </SubmitButton>
    </form>
  );
}
