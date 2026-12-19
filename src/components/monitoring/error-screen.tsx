"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { sendClientError } from "@/lib/client-error";

/** Fallback for error.tsx boundaries: reports the error, then offers a retry. */
export function ErrorScreen({ error, retry, homeHref = "/" }: { error: unknown; retry: () => void; homeHref?: string }) {
  const t = useTranslations();
  useEffect(() => {
    sendClientError(error, "boundary");
  }, [error]);
  const digest = error && typeof error === "object" && "digest" in error && error.digest ? String(error.digest) : null;
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="max-w-md space-y-4 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangleIcon className="size-6" />
        </span>
        <h1 className="font-display text-3xl font-extrabold tracking-tight uppercase">{t("errorPage.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("errorPage.text")}</p>
        <div className="flex justify-center gap-2">
          <Button onClick={() => retry()}>
            <RotateCcwIcon className="size-4" />
            {t("errorPage.retry")}
          </Button>
          <Link href={homeHref} className={buttonVariants({ variant: "outline" })}>
            {t("errorPage.home")}
          </Link>
        </div>
        {digest ? (
          <p className="text-xs text-muted-foreground">
            {t("errorPage.reference")}: <code className="font-mono">{digest}</code>
          </p>
        ) : null}
      </div>
    </div>
  );
}
