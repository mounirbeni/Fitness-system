"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { GYM_THEME_IDS, GYM_THEMES, themeCss, type GymThemeId } from "@/lib/themes";

/**
 * Colour-theme chooser (a native radio group named `theme`, so it works in any form).
 * With `livePreview`, the whole app recolours instantly while choosing; the preview is
 * dropped when the picker unmounts, so leaving without saving changes nothing.
 */
export function ThemePicker({ defaultValue, livePreview = false }: { defaultValue: GymThemeId; livePreview?: boolean }) {
  const t = useTranslations();
  const [value, setValue] = useState<GymThemeId>(defaultValue);

  useEffect(() => {
    if (!livePreview) return;
    // A <style> appended after the gym's own theme wins the cascade and covers
    // both light and dark mode (values come from the fixed allow-list only).
    const el = document.createElement("style");
    el.dataset.themePreview = value;
    el.textContent = themeCss(value);
    document.body.appendChild(el);
    return () => el.remove();
  }, [value, livePreview]);

  return (
    <fieldset className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      <legend className="sr-only">{t("settings.appearance")}</legend>
      {GYM_THEME_IDS.map((id) => {
        const th = GYM_THEMES[id];
        const checked = value === id;
        return (
          <label
            key={id}
            className={cn(
              "group relative cursor-pointer rounded-xl border bg-card p-2 transition-shadow has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              checked ? "border-foreground/40 shadow-sm ring-1 ring-foreground/20" : "hover:border-foreground/20",
            )}
          >
            <input type="radio" name="theme" value={id} checked={checked} onChange={() => setValue(id)} className="sr-only" />
            {/* Mini app preview: sidebar + primary button + chart bars */}
            <span aria-hidden className="flex h-14 overflow-hidden rounded-lg border">
              <span className="flex w-1/3 flex-col gap-1 p-1.5" style={{ background: th.sidebar }}>
                <span className="h-1.5 w-full rounded-full" style={{ background: th.sidebarPrimary }} />
                <span className="h-1 w-3/4 rounded-full opacity-40" style={{ background: th.sidebarForeground }} />
                <span className="h-1 w-2/3 rounded-full opacity-40" style={{ background: th.sidebarForeground }} />
              </span>
              <span className="flex flex-1 flex-col justify-between bg-white p-1.5">
                <span className="h-2.5 w-10 rounded" style={{ background: th.primary }} />
                <span className="flex h-5 items-end gap-0.5">
                  {[45, 70, 55, 90].map((h, i) => (
                    <span key={i} className="w-1.5 rounded-t-sm" style={{ height: `${h}%`, background: th.chart }} />
                  ))}
                </span>
              </span>
            </span>
            {checked ? (
              <span className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-foreground text-background shadow">
                <CheckIcon className="size-3" />
              </span>
            ) : null}
            <span className="mt-1.5 block px-0.5 text-xs leading-tight font-medium">{t(`themes.${id}`)}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
