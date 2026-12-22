"use client";

import { useTranslations } from "next-intl";
import { CheckIcon, RotateCcwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCall } from "@/components/forms/use-call";
import { setQuoteHandledAction } from "@/server/actions/quote";

export function QuoteHandledButton({ id, handled }: { id: string; handled: boolean }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  return (
    <Button variant="outline" className="h-9" disabled={pending} onClick={() => call(() => setQuoteHandledAction({ id, handled: !handled }))}>
      {handled ? <RotateCcwIcon /> : <CheckIcon />}
      {handled ? t("quote.admin.undo") : t("quote.admin.done")}
    </Button>
  );
}
