"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { LanguagesIcon } from "lucide-react";
import { setLocaleAction } from "@/server/actions/auth";
import { cn } from "@/lib/utils";
import { LOCALES, baseLocale } from "@/i18n/config";
import { SwitchMenu } from "./switch-menu";

const NAMES = { fr: "Français", en: "English", ar: "العربية" } as const;

export function LocaleSwitcher({ className, dark }: { className?: string; dark?: boolean }) {
  const t = useTranslations();
  const locale = baseLocale(useLocale());
  const router = useRouter();
  const [pending, start] = useTransition();
  const choose = (l: string) =>
    start(async () => {
      await setLocaleAction(l);
      router.refresh();
    });
  return (
    <SwitchMenu
      label={`${t("common.language")}: ${NAMES[locale]}`}
      value={locale}
      options={LOCALES.map((l) => ({ value: l, label: NAMES[l], lang: l }))}
      onChoose={choose}
      dark={dark}
      className={cn(pending && "opacity-60", className)}
    >
      <LanguagesIcon className="size-4" />
      <span className="uppercase">{locale === "ar" ? "ع" : locale}</span>
    </SwitchMenu>
  );
}
