"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckIcon, FlaskConicalIcon, RotateCcwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCall } from "@/components/forms/use-call";
import { resolveErrorGroupAction } from "@/server/actions/admin";

export function ResolveButton({ fingerprint, resolved, size = "xs" }: { fingerprint: string; resolved: boolean; size?: "xs" | "sm" }) {
  const t = useTranslations();
  const router = useRouter();
  const { call, pending } = useCall();
  return (
    <Button
      size={size}
      variant="outline"
      disabled={pending}
      onClick={() =>
        call(() => resolveErrorGroupAction({ fingerprint, resolved: !resolved }), {
          success: resolved ? t("common.saved") : t("errorReports.resolvedToast"),
          onSuccess: () => router.refresh(),
        })
      }
    >
      {resolved ? <RotateCcwIcon className="size-3.5" /> : <CheckIcon className="size-3.5" />}
      {resolved ? t("errorReports.reopen") : t("errorReports.resolve")}
    </Button>
  );
}

/** Fires one real server error and one real browser error through the normal paths. */
export function TestErrorButtons() {
  const t = useTranslations();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <FlaskConicalIcon className="size-3.5" />
        {t("errorReports.test")}
      </span>
      <Button
        size="xs"
        variant="outline"
        onClick={async () => {
          await fetch("/api/admin/test-error", { method: "POST" }).catch(() => {});
          toast.success(t("errorReports.testSent"));
        }}
      >
        {t("errorReports.testServer")}
      </Button>
      <Button
        size="xs"
        variant="outline"
        onClick={() => {
          toast.success(t("errorReports.testSent"));
          // Thrown outside React on purpose: goes through the global window "error" listener.
          setTimeout(() => {
            throw new Error(`Test error from the admin panel (browser) — ${new Date().toISOString()}`);
          }, 0);
        }}
      >
        {t("errorReports.testClient")}
      </Button>
    </div>
  );
}
