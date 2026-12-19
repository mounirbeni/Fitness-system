"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useCall } from "@/components/forms/use-call";
import { extendTrialAction, setGymSuspendedAction } from "@/server/actions/admin";

export function GymAdminActions({ id, name, suspended }: { id: string; name: string; suspended: boolean }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <div className="flex justify-end gap-1.5">
      <Button size="xs" variant="outline" disabled={pending} onClick={() => call(() => extendTrialAction({ id, days: 7 }), { success: t("common.saved") })}>
        {t("admin.extend7")}
      </Button>
      {suspended ? (
        <Button size="xs" variant="outline" disabled={pending} onClick={() => call(() => setGymSuspendedAction({ id, suspended: false }), { success: t("common.saved") })}>
          {t("admin.reactivate")}
        </Button>
      ) : (
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogTrigger render={<Button size="xs" variant="destructive" disabled={pending} />}>{t("admin.suspend")}</AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("admin.suspendTitle", { gym: name })}</AlertDialogTitle>
              <AlertDialogDescription>{t("admin.suspendText")}</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor={`reason-${id}`}>{t("admin.reason")}</Label>
              <Input id={`reason-${id}`} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
              <Button
                variant="destructive"
                disabled={pending}
                onClick={() =>
                  call(() => setGymSuspendedAction({ id, suspended: true, reason: reason.trim() || undefined }), {
                    success: t("common.saved"),
                    onSuccess: () => {
                      setOpen(false);
                      setReason("");
                    },
                  })
                }
              >
                {pending ? <Loader2Icon className="size-4 animate-spin" /> : null}
                {t("admin.suspendConfirm")}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
