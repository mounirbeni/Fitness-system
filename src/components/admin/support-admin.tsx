"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArchiveIcon, ArchiveRestoreIcon, LockIcon, MegaphoneIcon, RotateCcwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldError, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { ReplyBox } from "@/components/support/support-forms";
import { ANNOUNCEMENT_KINDS } from "@/db/schema/support";
import { adminReplyTicketAction, archiveAnnouncementAction, createAnnouncementAction, setTicketStatusAction } from "@/server/actions/admin";

export function AdminReplyBox({ ticketId }: { ticketId: string }) {
  const t = useTranslations();
  const router = useRouter();
  const { call } = useCall();
  return (
    <ReplyBox
      label={t("adminSupport.send")}
      placeholder={t("support.replyPlaceholder")}
      onSend={(body) =>
        new Promise((resolve) =>
          call(
            async () => {
              const r = await adminReplyTicketAction({ ticketId, body });
              resolve(r);
              return r;
            },
            { success: t("adminSupport.sent"), onSuccess: () => router.refresh() },
          ),
        )
      }
    />
  );
}

export function TicketStatusButton({ ticketId, closed }: { ticketId: string; closed: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const { call, pending } = useCall();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        call(() => setTicketStatusAction({ ticketId, status: closed ? "open" : "closed" }), { success: t("common.saved"), onSuccess: () => router.refresh() })
      }
    >
      {closed ? <RotateCcwIcon className="size-4" /> : <LockIcon className="size-4" />}
      {closed ? t("adminSupport.reopen") : t("adminSupport.close")}
    </Button>
  );
}

export function AnnouncementForm({ gyms, totalGyms, defaultTarget }: { gyms: { id: string; name: string; city: string | null }[]; totalGyms: number; defaultTarget: string }) {
  const t = useTranslations();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const { formProps, pending, fieldErrors } = useFormAction(createAnnouncementAction, {
    successMessage: t("announcements.sent"),
    onSuccess: () => {
      formRef.current?.reset();
      router.refresh();
    },
  });
  return (
    <form ref={formRef} {...formProps} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("announcements.audience")} name="target" error={fieldErrors.target}>
          <NativeSelect id="f-target" name="target" defaultValue={defaultTarget}>
            <option value="all">{t("announcements.allGyms", { n: totalGyms })}</option>
            {gyms.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
                {g.city ? ` — ${g.city}` : ""}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t("announcements.kind")} name="kind" error={fieldErrors.kind}>
          <NativeSelect id="f-kind" name="kind" defaultValue="info">
            {ANNOUNCEMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`notifications.kinds.${k}`)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field label={t("announcements.titleLabel")} name="title" required maxLength={150} error={fieldErrors.title} />
      <div className="grid gap-1.5">
        <label htmlFor="f-body" className="text-sm font-medium">
          {t("announcements.body")}
        </label>
        <Textarea id="f-body" name="body" required rows={5} maxLength={5000} className="min-h-28" aria-invalid={!!fieldErrors.body || undefined} />
        <FieldError code={fieldErrors.body} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{t("announcements.kindHint")}</p>
        <SubmitButton pending={pending}>
          <MegaphoneIcon />
          {t("announcements.send")}
        </SubmitButton>
      </div>
    </form>
  );
}

export function ArchiveAnnouncementButton({ id, archived }: { id: string; archived: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const { call, pending } = useCall();
  return (
    <Button
      size="xs"
      variant="outline"
      disabled={pending}
      onClick={() => call(() => archiveAnnouncementAction({ id, archived: !archived }), { success: t("common.saved"), onSuccess: () => router.refresh() })}
    >
      {archived ? <ArchiveRestoreIcon className="size-3.5" /> : <ArchiveIcon className="size-3.5" />}
      {archived ? t("announcements.unarchive") : t("announcements.archive")}
    </Button>
  );
}
