"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, SubmitButton, useFormAction } from "@/components/forms/form";
import { createInvoiceAction } from "@/server/actions/invoices";

const link = "me-1 text-xs text-primary hover:underline";

/** Opens the invoice of a payment, or asks who it is for and issues it. */
export function InvoiceButton({ paymentId, invoiceId, buyer }: { paymentId: string; invoiceId: string | null; buyer: { name: string; address: string | null } }) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { formProps, pending, fieldErrors } = useFormAction(createInvoiceAction, {
    onSuccess: (d) => {
      setOpen(false);
      if (d) router.push(`/print/invoice/${d.id}`);
    },
  });
  if (invoiceId) {
    return (
      <a href={`/print/invoice/${invoiceId}`} target="_blank" rel="noreferrer" className={link}>
        {t("invoice.title")}
      </a>
    );
  }
  return (
    <>
      <button type="button" className={link} onClick={() => setOpen(true)}>
        {t("invoice.create")}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="text-start whitespace-normal sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("invoice.create")}</DialogTitle>
            <DialogDescription>{t("invoice.createDesc")}</DialogDescription>
          </DialogHeader>
          <form {...formProps} className="grid gap-4">
            <input type="hidden" name="paymentId" value={paymentId} />
            <Field label={t("invoice.buyer")} name="buyerName" required maxLength={120} defaultValue={buyer.name} error={fieldErrors.buyerName} />
            <Field label={t("invoice.buyerIce")} name="buyerIce" dir="ltr" inputMode="numeric" maxLength={20} error={fieldErrors.buyerIce} />
            <Field label={t("common.address")} name="buyerAddress" maxLength={200} defaultValue={buyer.address ?? ""} error={fieldErrors.buyerAddress} />
            <DialogFooter>
              <SubmitButton pending={pending}>{t("invoice.issue")}</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
