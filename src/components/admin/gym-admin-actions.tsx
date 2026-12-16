"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useCall } from "@/components/forms/use-call";
import { extendTrialAction, setGymSuspendedAction } from "@/server/actions/admin";

export function GymAdminActions({ id, suspended }: { id: string; suspended: boolean }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  return (
    <div className="flex justify-end gap-1.5">
      <Button size="xs" variant="outline" disabled={pending} onClick={() => call(() => extendTrialAction({ id, days: 7 }), { success: t("common.saved") })}>
        {t("admin.extend7")}
      </Button>
      <Button
        size="xs"
        variant={suspended ? "outline" : "destructive"}
        disabled={pending}
        onClick={() => call(() => setGymSuspendedAction({ id, suspended: !suspended }), { success: t("common.saved") })}
      >
        {suspended ? t("admin.reactivate") : t("admin.suspend")}
      </Button>
    </div>
  );
}
