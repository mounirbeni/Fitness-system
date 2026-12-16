"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { COLOR_SCHEME_COOKIE, COLOR_SCHEMES, type ColorScheme } from "@/lib/color-scheme";
import { cn } from "@/lib/utils";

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

/** Segmented light / dark / system switch. `dark` styles it for dark surfaces (sidebar, hero). */
export function ThemeToggle({ className, dark }: { className?: string; dark?: boolean }) {
  const t = useTranslations();
  const current = useSyncExternalStore(subscribe, read, () => "system" as ColorScheme);
  return (
    <div
      role="radiogroup"
      aria-label={t("common.colorScheme.label")}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-lg border p-0.5",
        dark ? "border-sidebar-border bg-sidebar-accent/40" : "bg-background",
        className,
      )}
    >
      {COLOR_SCHEMES.map((s) => {
        const Icon = ICONS[s];
        const active = current === s;
        return (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={active}
            title={t(`common.colorScheme.${s}`)}
            aria-label={t(`common.colorScheme.${s}`)}
            onClick={() => apply(s)}
            className={cn(
              "grid size-6 place-items-center rounded-md transition-colors",
              active
                ? dark
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "bg-primary text-primary-foreground"
                : dark
                  ? "text-sidebar-foreground/70 hover:text-white"
                  : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" />
          </button>
        );
      })}
    </div>
  );
}
