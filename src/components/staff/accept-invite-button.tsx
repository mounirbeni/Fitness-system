"use client";

import { useTranslations } from "next-intl";
import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCall } from "@/components/forms/use-call";
import { acceptInvitationAction } from "@/server/actions/staff";

export function AcceptInviteButton({ token }: { token: string }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  return (
    <Button className="h-9 w-full" disabled={pending} onClick={() => call(() => acceptInvitationAction({ token }))}>
      {pending ? <Loader2Icon className="animate-spin" /> : null}
      {t("invite.accept")}
    </Button>
  );
}
