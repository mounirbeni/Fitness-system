"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { PlusIcon, Undo2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { EXPENSE_CATEGORIES } from "@/lib/expenses";
import { formatDh } from "@/lib/money";
import { addExpenseAction, voidExpenseAction } from "@/server/actions/expenses";

export function AddExpenseDialog({ today }: { today: string }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const { formProps, pending, fieldErrors } = useFormAction(addExpenseAction, {
    successMessage: t("expenses.added"),
    onSuccess: () => setOpen(false),
  });
  return (
    <>
      <Button className="h-9" onClick={() => setOpen(true)}>
        <PlusIcon />
        {t("expenses.add")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("expenses.add")}</DialogTitle>
            <DialogDescription>{t("expenses.addDesc")}</DialogDescription>
          </DialogHeader>
          <form {...formProps} className="grid gap-4">
            <Field label={t("expenses.category")} name="category" error={fieldErrors.category}>
              <NativeSelect id="f-category" name="category" defaultValue={EXPENSE_CATEGORIES[0]}>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`expenses.categories.${c}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t("payments.amount")} name="amount" inputMode="decimal" required autoFocus error={fieldErrors.amount} />
            <Field label={t("payments.date")} name="spentOn" type="date" required defaultValue={today} max={today} error={fieldErrors.spentOn} />
            <Field label={t("common.notes")} name="note" maxLength={300} error={fieldErrors.note} />
            <DialogFooter>
              <SubmitButton pending={pending}>{t("common.save")}</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function VoidExpenseButton({ id, amount }: { id: string; amount: number }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="icon-sm" onClick={() => setOpen(true)} aria-label={t("payments.void")} title={t("payments.void")}>
        <Undo2Icon />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("expenses.voidTitle")}</DialogTitle>
            <DialogDescription>{t("expenses.voidDesc", { amount: formatDh(amount) })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => call(() => voidExpenseAction({ id }), { success: t("expenses.voided"), onSuccess: () => setOpen(false) })}
            >
              {t("payments.void")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
