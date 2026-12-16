"use client";

import { useTranslations } from "next-intl";
import { PrinterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  const t = useTranslations();
  return (
    <Button onClick={() => window.print()} className="h-9">
      <PrinterIcon />
      {t("common.print")}
    </Button>
  );
}
