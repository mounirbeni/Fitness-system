"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { COLOR_SCHEME_COOKIE, COLOR_SCHEMES, type ColorScheme } from "@/lib/color-scheme";
import { SwitchMenu } from "./switch-menu";

const listeners = new Set<() => void>();

function read(): ColorScheme {
  const m = document.cookie.match(new RegExp(`(?:^|; )${COLOR_SCHEME_COOKIE}=(light|dark|system)`));
  return (m?.[1] as ColorScheme) ?? "system";
}

function apply(pref: ColorScheme) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COLOR_SCHEME_COOKIE}=${pref}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const ICONS = { light: SunIcon, dark: MoonIcon, system: MonitorIcon } as const;

/** Light / dark / system menu. `dark` styles its button for dark surfaces (sidebar, hero). */
export function ThemeToggle({ className, dark }: { className?: string; dark?: boolean }) {
  const t = useTranslations();
  const current = useSyncExternalStore(subscribe, read, () => "system" as ColorScheme);
  const CurrentIcon = ICONS[current];
  return (
    <SwitchMenu
      label={`${t("common.colorScheme.label")}: ${t(`common.colorScheme.${current}`)}`}
      value={current}
      options={COLOR_SCHEMES.map((s) => {
        const Icon = ICONS[s];
        return { value: s, label: t(`common.colorScheme.${s}`), icon: <Icon className="size-4" /> };
      })}
      onChoose={apply}
      dark={dark}
      className={className}
    >
      <CurrentIcon className="size-4" />
    </SwitchMenu>
  );
}
