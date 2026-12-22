"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  BanknoteIcon,
  CalendarPlusIcon,
  MoreHorizontalIcon,
  PencilIcon,
  ArchiveIcon,
  ArchiveRestoreIcon,
  QrCodeIcon,
  SnowflakeIcon,
  PlayIcon,
  BanIcon,
  Undo2Icon,
  PrinterIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { formatDh } from "@/lib/money";
import {
  regenerateQrAction,
  setClientArchivedAction,
  updateClientAction,
  updateClientPhotoAction,
} from "@/server/actions/clients";
import {
  cancelSubscriptionAction,
  freezeSubscriptionAction,
  recordPaymentAction,
  sellSubscriptionAction,
  unfreezeSubscriptionAction,
  voidPaymentAction,
} from "@/server/actions/money";
import { MemberFields, type MemberDefaults } from "./member-fields";
import { PhotoPicker } from "./photo-picker";
import { PAYMENT_METHOD_KEYS, SaleFields, type PlanOption } from "./sale-fields";

/* ------------------------------- Sell / renew ------------------------------ */

export function SellDialog({
  clientId,
  plans,
  defaultStart,
  canDiscount,
  label,
}: {
  clientId: string;
  plans: PlanOption[];
  defaultStart: string;
  canDiscount: boolean;
  label: string;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const { formProps, pending, fieldErrors } = useFormAction(sellSubscriptionAction, {
    successMessage: t("sale.done"),
    onSuccess: () => setOpen(false),
  });
  return (
    <>
      <Button className="h-9" onClick={() => setOpen(true)} disabled={plans.length === 0}>
        <CalendarPlusIcon />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>{t("sale.dialogDesc")}</DialogDescription>
          </DialogHeader>
          <form {...formProps} className="grid gap-4">
            <input type="hidden" name="clientId" value={clientId} />
            <SaleFields plans={plans} errors={fieldErrors} defaultStart={defaultStart} canDiscount={canDiscount} />
            <DialogFooter>
              <SubmitButton pending={pending}>{t("sale.confirm")}</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* --------------------------------- Payment -------------------------------- */

export function PaymentDialog({
  clientId,
  subscriptions,
}: {
  clientId: string;
  subscriptions: { id: string; planName: string; due: number }[];
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const withDue = subscriptions.filter((s) => s.due > 0);
  const [subId, setSubId] = useState(withDue[0]?.id ?? "");
  const due = withDue.find((s) => s.id === subId)?.due;
  const { formProps, pending, fieldErrors } = useFormAction(recordPaymentAction, {
    onSuccess: (d) => {
      setOpen(false);
      if (d) toast.success(t("payments.recorded", { n: d.receiptNumber }));
    },
  });
  return (
    <>
      <Button
        variant="outline"
        className="h-9"
        onClick={() => {
          // Debts change while the page stays open (sale, payment): always start from the current one.
          setSubId(withDue[0]?.id ?? "");
          setOpen(true);
        }}
      >
        <BanknoteIcon />
        {t("payments.record")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("payments.record")}</DialogTitle>
            <DialogDescription>{t("payments.recordDesc")}</DialogDescription>
          </DialogHeader>
          <form key={String(open)} {...formProps} className="grid gap-4">
            <input type="hidden" name="clientId" value={clientId} />
            <Field label={t("payments.for")} name="subscriptionId" error={fieldErrors.subscriptionId}>
              <NativeSelect id="f-subscriptionId" name="subscriptionId" value={subId} onChange={(e) => setSubId(e.target.value)}>
                {withDue.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.planName} — {t("payments.dueShort", { amount: formatDh(s.due) })}
                  </option>
                ))}
                <option value="">{t("payments.other")}</option>
              </NativeSelect>
            </Field>
            <Field
              label={t("payments.amount")}
              name="amount"
              inputMode="decimal"
              required
              defaultValue={due ? String(due / 100) : ""}
              key={subId}
              error={fieldErrors.amount}
              autoFocus
            />
            <Field label={t("sale.method")} name="method" error={fieldErrors.method}>
              <NativeSelect id="f-method-pay" name="method" defaultValue="cash">
                {PAYMENT_METHOD_KEYS.map((m) => (
                  <option key={m} value={m}>
                    {t(`methods.${m}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t("common.notes")} name="note" error={fieldErrors.note} />
            <DialogFooter>
              <SubmitButton pending={pending}>{t("payments.save")}</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}


/* --------------------------------- Edit ----------------------------------- */

export function EditMemberDialog({ id, defaults, photoUrl }: { id: string; defaults: MemberDefaults; photoUrl: string | null }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const { call } = useCall();
  const { formProps, pending, fieldErrors } = useFormAction(updateClientAction, {
    successMessage: t("common.saved"),
    onSuccess: () => setOpen(false),
  });
  return (
    <>
      <Button variant="outline" className="h-9" onClick={() => setOpen(true)}>
        <PencilIcon />
        {t("common.edit")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("members.edit")}</DialogTitle>
          </DialogHeader>
          <PhotoPicker
            initialUrl={photoUrl}
            onChange={(url) => url && call(() => updateClientPhotoAction({ id, photo: url }), { success: t("members.photoSaved") })}
          />
          <form {...formProps} className="grid gap-4">
            <input type="hidden" name="id" value={id} />
            <MemberFields errors={fieldErrors} defaults={defaults} />
            <DialogFooter>
              <SubmitButton pending={pending}>{t("common.save")}</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* --------------------------------- More menu ------------------------------- */

export function MemberMenu({ id, archived, canArchive, canWrite }: { id: string; archived: boolean; canArchive: boolean; canWrite: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const { call } = useCall();
  const [confirmQr, setConfirmQr] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" className="size-9" aria-label={t("common.more")} />}>
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onClick={() => window.open(`/print/card/${id}`, "_blank", "noopener")}>
            <PrinterIcon />
            {t("members.printCard")}
          </DropdownMenuItem>
          {canWrite ? (
            <DropdownMenuItem onClick={() => setConfirmQr(true)}>
              <QrCodeIcon />
              {t("members.regenerateQr")}
            </DropdownMenuItem>
          ) : null}
          {canArchive ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant={archived ? "default" : "destructive"}
                onClick={() =>
                  call(() => setClientArchivedAction({ id, archived: !archived }), {
                    success: archived ? t("members.restored") : t("members.archived"),
                    onSuccess: () => router.refresh(),
                  })
                }
              >
                {archived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
                {archived ? t("members.restore") : t("members.archive")}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={confirmQr} onOpenChange={setConfirmQr}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("members.regenerateQr")}</DialogTitle>
            <DialogDescription>{t("members.regenerateQrDesc")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              onClick={() =>
                call(() => regenerateQrAction({ id }), {
                  success: t("members.qrRegenerated"),
                  onSuccess: () => setConfirmQr(false),
                })
              }
            >
              {t("common.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* --------------------------- Subscription actions -------------------------- */

export function SubscriptionActions({ id, status }: { id: string; status: "active" | "frozen" | "canceled" }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (status === "canceled") return null;
  return (
    <div className="flex flex-wrap gap-2">
      {status === "active" ? (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => call(() => freezeSubscriptionAction({ id }), { success: t("subs.frozenOk") })}>
          <SnowflakeIcon />
          {t("subs.freeze")}
        </Button>
      ) : (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => call(() => unfreezeSubscriptionAction({ id }), { success: t("subs.unfrozenOk") })}>
          <PlayIcon />
          {t("subs.unfreeze")}
        </Button>
      )}
      <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setCancelOpen(true)}>
        <BanIcon />
        {t("subs.cancel")}
      </Button>
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("subs.cancelTitle")}</DialogTitle>
            <DialogDescription>{t("subs.cancelDesc")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="cancel-reason">{t("common.reason")}</Label>
            <Textarea id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
          </div>
          <DialogFooter>
            <Button
              variant="destructive"
              disabled={pending || reason.trim().length < 3}
              onClick={() =>
                call(() => cancelSubscriptionAction({ id, reason }), {
                  success: t("subs.canceledOk"),
                  onSuccess: () => setCancelOpen(false),
                })
              }
            >
              {t("subs.cancel")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ------------------------------- Void payment ------------------------------ */

export function VoidPaymentButton({ id, receiptNumber, amount }: { id: string; receiptNumber: number; amount: number }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <>
      <Button variant="ghost" size="icon-sm" onClick={() => setOpen(true)} aria-label={t("payments.void")} title={t("payments.void")}>
        <Undo2Icon />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("payments.voidTitle", { n: receiptNumber })}</DialogTitle>
            <DialogDescription>{t("payments.voidDesc", { amount: formatDh(amount) })}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor={`void-${id}`}>{t("common.reason")}</Label>
            <Textarea id={`void-${id}`} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
          </div>
          <DialogFooter>
            <Button
              variant="destructive"
              disabled={pending || reason.trim().length < 3}
              onClick={() =>
                call(() => voidPaymentAction({ id, reason }), {
                  success: t("payments.voided"),
                  onSuccess: () => setOpen(false),
                })
              }
            >
              {t("payments.void")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
