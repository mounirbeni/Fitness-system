"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2Icon, MessageSquarePlusIcon, SendIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldError, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { TICKET_CATEGORIES } from "@/db/schema/support";
import { createTicketAction, replyTicketAction } from "@/server/actions/support";

export function NewTicketDialog() {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { formProps, pending, fieldErrors } = useFormAction(createTicketAction, {
    successMessage: t("support.sent"),
    onSuccess: (d) => {
      setOpen(false);
      if (d?.id) router.push(`/support/${d.id}`);
    },
  });
  return (
    <>
      <Button className="h-9" onClick={() => setOpen(true)}>
        <MessageSquarePlusIcon />
        {t("support.new")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("support.newTitle")}</DialogTitle>
            <DialogDescription>{t("support.newText")}</DialogDescription>
          </DialogHeader>
          <form {...formProps} className="grid gap-4">
            <Field label={t("support.category")} name="category" error={fieldErrors.category}>
              <NativeSelect id="f-category" name="category" defaultValue="question">
                {TICKET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`support.categories.${c}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t("support.subject")} name="subject" required maxLength={150} error={fieldErrors.subject} />
            <div className="grid gap-1.5">
              <label htmlFor="f-body" className="text-sm font-medium">
                {t("support.message")}
              </label>
              <Textarea id="f-body" name="body" required rows={6} maxLength={5000} className="min-h-32" aria-invalid={!!fieldErrors.body || undefined} />
              <FieldError code={fieldErrors.body} />
            </div>
            <DialogFooter>
              <SubmitButton pending={pending}>
                <SendIcon />
                {t("support.send")}
              </SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Reply box shared by the gym thread and the admin thread. */
export function ReplyBox({ onSend, label, placeholder }: { onSend: (body: string) => Promise<{ ok: boolean; error?: string }>; label: string; placeholder: string }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || body.trim().length < 2) return;
        setBusy(true);
        const r = await onSend(body.trim()).finally(() => setBusy(false));
        if (r.ok) setBody("");
      }}
    >
      <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={placeholder} rows={4} maxLength={5000} className="min-h-24" />
      <div className="flex justify-end">
        <Button type="submit" disabled={busy || body.trim().length < 2}>
          {busy ? <Loader2Icon className="size-4 animate-spin" /> : <SendIcon className="size-4" />}
          {label}
        </Button>
      </div>
    </form>
  );
}

export function GymReplyBox({ ticketId }: { ticketId: string }) {
  const t = useTranslations();
  const router = useRouter();
  const { call } = useCall();
  return (
    <ReplyBox
      label={t("support.reply")}
      placeholder={t("support.replyPlaceholder")}
      onSend={(body) =>
        new Promise((resolve) =>
          call(
            async () => {
              const r = await replyTicketAction({ ticketId, body });
              resolve(r);
              return r;
            },
            { success: t("support.replied"), onSuccess: () => router.refresh() },
          ),
        )
      }
    />
  );
}
