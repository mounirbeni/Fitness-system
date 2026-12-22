"use client";

import { useTranslations } from "next-intl";
import { UserMinusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCall } from "@/components/forms/use-call";
import { unbookClassAction } from "@/server/actions/classes";

/** Takes someone off the waiting list. The order of the others doesn't change. */
export function RemoveWaitingButton({ id, name }: { id: string; name: string }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-9 text-muted-foreground"
      disabled={pending}
      aria-label={`${t("classes.unregister")} — ${name}`}
      title={t("classes.unregister")}
      onClick={() => call(() => unbookClassAction({ id }))}
    >
      <UserMinusIcon />
    </Button>
  );
}
