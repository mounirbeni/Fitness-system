"use client";

import { useTransition } from "react";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { LanguagesIcon } from "lucide-react";
import { setLocaleAction } from "@/server/actions/auth";
import { cn } from "@/lib/utils";
import { LOCALES, baseLocale } from "@/i18n/config";

export function LocaleSwitcher({ className, dark }: { className?: string; dark?: boolean }) {
  const locale = baseLocale(useLocale());
  const router = useRouter();
  const [pending, start] = useTransition();
  const choose = (l: string) =>
    start(async () => {
      await setLocaleAction(l);
      router.refresh();
    });
  return (
    <div
      className={cn(
        "inline-flex items-center gap-0.5 rounded-lg border p-0.5 text-xs font-medium",
        dark ? "border-sidebar-border bg-sidebar-accent/40" : "bg-background",
        pending && "opacity-60",
        className,
      )}
    >
      <LanguagesIcon className={cn("mx-1 size-3.5 max-sm:hidden", dark ? "text-sidebar-foreground/60" : "text-muted-foreground")} />
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => choose(l)}
          aria-pressed={locale === l}
          aria-label={{ fr: "Français", en: "English", ar: "العربية" }[l]}
          className={cn(
            "rounded-md px-2 py-1 uppercase transition-colors",
            locale === l
              ? dark
                ? "bg-sidebar-primary text-sidebar-primary-foreground"
                : "bg-primary text-primary-foreground"
              : dark
                ? "text-sidebar-foreground/70 hover:text-white"
                : "text-muted-foreground hover:text-foreground",
          )}
        >
          {l === "ar" ? "ع" : l}
        </button>
      ))}
    </div>
  );
}
