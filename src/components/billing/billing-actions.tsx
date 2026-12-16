"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2Icon, RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { cancelSubscriptionAction, refreshBillingAction, startCheckoutAction } from "@/server/actions/billing";

function PayPalMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path
        fill="currentColor"
        d="M7.1 21.4H3.6a.5.5 0 0 1-.5-.6L5.9 3.1A.9.9 0 0 1 6.8 2.4h6.4c3.6 0 5.7 1.8 5.2 5-.6 3.8-3.1 5.6-6.6 5.6H9.9a.9.9 0 0 0-.9.7l-.9 6.9a.9.9 0 0 1-1 .8Zm12.5-13c-.7 4.3-3.6 6.6-7.6 6.6h-1.4l-1 6.3a.7.7 0 0 1-.7.6H6.6l.2-1.3h1.6a1 1 0 0 0 1-.9l.8-5.6c.1-.3.3-.5.6-.5h1.5c4.1 0 7-2.1 7.6-6.3l.2-1.4c.4.6.6 1.5.5 2.5Z"
      />
    </svg>
  );
}

export function SubscribeButton({ label }: { label: string }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const [leaving, setLeaving] = useState(false);
  const busy = pending || leaving;
  return (
    <Button
      size="lg"
      className="h-12 w-full gap-2 text-base font-semibold"
      disabled={busy}
      onClick={() =>
        call(() => startCheckoutAction(), {
          onSuccess: (d) => {
            if (!d?.url) return;
            setLeaving(true);
            window.location.assign(d.url);
          },
        })
      }
    >
      {busy ? <Loader2Icon className="size-4 animate-spin" /> : <PayPalMark />}
      {leaving ? t("billing.redirecting") : label}
    </Button>
  );
}

export function CancelSubscriptionButton({ until }: { until: string | null }) {
  const t = useTranslations();
  const router = useRouter();
  const { call, pending } = useCall();
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" />}>
        {t("billing.cancel")}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("billing.cancelTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{until ? t("billing.cancelTextUntil", { date: until }) : t("billing.cancelText")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("billing.keep")}</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              call(() => cancelSubscriptionAction({}), {
                success: t("billing.canceledToast"),
                onSuccess: () => {
                  setOpen(false);
                  router.refresh();
                },
              })
            }
          >
            {pending ? <Loader2Icon className="size-4 animate-spin" /> : null}
            {t("billing.cancelConfirm")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function RefreshBillingButton() {
  const t = useTranslations();
  const router = useRouter();
  const { call, pending } = useCall();
  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={() => call(() => refreshBillingAction(), { success: t("billing.refreshed"), onSuccess: () => router.refresh() })}>
      <RefreshCwIcon className={pending ? "size-3.5 animate-spin" : "size-3.5"} />
      {t("billing.refresh")}
    </Button>
  );
}
