"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { LEAD_STATUSES, type LeadStatus } from "@/db/schema/app";
import { deleteLeadAction, saveLeadAction, setLeadStatusAction } from "@/server/actions/leads";

type Plan = { id: string; name: string };
type Lead = { id: string; name: string; phone: string | null; planId: string | null; planName: string | null; followUpOn: string | null; notes: string | null };

export function LeadDialog({ plans, lead }: { plans: Plan[]; lead?: Lead }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const { formProps, pending, fieldErrors } = useFormAction(saveLeadAction, { successMessage: t("common.saved"), onSuccess: () => setOpen(false) });
  // A plan no longer on sale stays selected until someone changes it.
  const options = lead?.planId && !plans.some((p) => p.id === lead.planId) ? [...plans, { id: lead.planId, name: lead.planName ?? "—" }] : plans;
  return (
    <>
      {lead ? (
        <Button variant="ghost" size="icon" className="size-9" onClick={() => setOpen(true)} aria-label={`${t("common.edit")} — ${lead.name}`} title={t("common.edit")}>
          <PencilIcon />
        </Button>
      ) : (
        <Button className="h-9" onClick={() => setOpen(true)}>
          <PlusIcon />
          {t("leads.add")}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{lead ? lead.name : t("leads.add")}</DialogTitle>
            <DialogDescription>{t("leads.addDesc")}</DialogDescription>
          </DialogHeader>
          <form {...formProps} className="grid gap-4">
            {lead ? <input type="hidden" name="id" value={lead.id} /> : null}
            <Field label={t("leads.name")} name="name" required maxLength={120} defaultValue={lead?.name} autoComplete="off" error={fieldErrors.name} />
            <Field label={t("common.phone")} name="phone" type="tel" defaultValue={lead?.phone ?? ""} autoComplete="off" error={fieldErrors.phone} />
            <Field label={t("leads.plan")} name="planId" error={fieldErrors.planId}>
              <NativeSelect id="f-planId" name="planId" defaultValue={lead?.planId ?? ""}>
                <option value="">—</option>
                {options.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t("leads.followUp")} name="followUpOn" type="date" defaultValue={lead?.followUpOn ?? ""} error={fieldErrors.followUpOn} />
            <Field label={t("common.notes")} name="notes" error={fieldErrors.notes}>
              <Textarea id="f-notes" name="notes" rows={2} maxLength={1000} defaultValue={lead?.notes ?? ""} />
            </Field>
            <DialogFooter>
              <SubmitButton pending={pending}>{t("common.save")}</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function LeadStatusSelect({ id, name, status }: { id: string; name: string; status: LeadStatus }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  return (
    <NativeSelect
      className="h-9 w-auto"
      aria-label={`${t("leads.status")} — ${name}`}
      value={status}
      disabled={pending}
      onChange={(e) => {
        const to = e.target.value;
        call(() => setLeadStatusAction({ id, status: to }), { success: t("common.saved") });
      }}
    >
      {LEAD_STATUSES.map((s) => (
        <option key={s} value={s}>
          {t(`leads.statuses.${s}`)}
        </option>
      ))}
    </NativeSelect>
  );
}

export function DeleteLeadButton({ id, name }: { id: string; name: string }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="icon" className="size-9" onClick={() => setOpen(true)} aria-label={`${t("leads.delete")} — ${name}`} title={t("leads.delete")}>
        <Trash2Icon />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("leads.deleteTitle", { name })}</DialogTitle>
            <DialogDescription>{t("leads.deleteDesc")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="destructive" disabled={pending} onClick={() => call(() => deleteLeadAction({ id }), { success: t("leads.deleted"), onSuccess: () => setOpen(false) })}>
              {t("leads.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
