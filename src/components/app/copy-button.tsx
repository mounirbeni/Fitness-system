"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CopyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const t = useTranslations();
  return (
    <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(value).then(() => toast.success(t("common.copied")))}>
      <CopyIcon />
      {label}
    </Button>
  );
}
