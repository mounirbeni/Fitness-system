"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { LockIcon, UnlockIcon } from "lucide-react";
import { Field, SubmitButton, useFormAction } from "@/components/forms/form";
import { Textarea } from "@/components/ui/textarea";
import { formatDh } from "@/lib/money";
import { closeCashAction, openCashAction } from "@/server/actions/money";

export function OpenCashForm() {
  const t = useTranslations();
  const { formProps, pending, fieldErrors } = useFormAction(openCashAction, { successMessage: t("cash.openedOk") });
  return (
    <form {...formProps} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <Field label={t("cash.openingFloat")} name="openingFloat" inputMode="decimal" defaultValue="0" error={fieldErrors.openingFloat} hint={t("cash.openingFloatHint")} className="sm:w-56" />
      <SubmitButton pending={pending}>
        <UnlockIcon />
        {t("cash.open")}
      </SubmitButton>
    </form>
  );
}

/** Blind count: the expected amount is revealed only after counting, to keep the count honest. */
export function CloseCashForm() {
  const t = useTranslations();
  const [counted, setCounted] = useState("");
  const { formProps, pending, fieldErrors } = useFormAction(closeCashAction, {
    onSuccess: (d) => {
      if (!d) return;
      if (d.difference === 0) toast.success(t("cash.closedBalanced"));
      else toast.warning(t("cash.closedDiff", { amount: formatDh(d.difference, { sign: true }) }));
    },
  });
  return (
    <form {...formProps} className="grid gap-4">
      <Field label={t("cash.counted")} name="countedCash" inputMode="decimal" required value={counted} onChange={(e) => setCounted(e.target.value)} error={fieldErrors.countedCash} />
      <Field label={t("common.notes")} name="closingNote" error={fieldErrors.closingNote}>
        <Textarea id="f-closingNote" name="closingNote" rows={2} placeholder={t("cash.notePh")} />
      </Field>
      <SubmitButton pending={pending} variant="outline">
        <LockIcon />
        {t("cash.close")}
      </SubmitButton>
    </form>
  );
}
