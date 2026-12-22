"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangleIcon, CheckCircle2Icon, ChevronDownIcon, SearchIcon, XCircleIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { findModels, MODEL_GROUPS } from "@/lib/device-models";
import { cn } from "@/lib/utils";

const LOOK = {
  documented: { Icon: CheckCircle2Icon, color: "text-emerald-700" },
  check: { Icon: AlertTriangleIcon, color: "text-amber-700" },
  none: { Icon: XCircleIcon, color: "text-red-700" },
} as const;

const BRANDS = [...new Set(MODEL_GROUPS.map((g) => g.brand))].map((brand) => ({ brand, groups: MODEL_GROUPS.filter((g) => g.brand === brand) }));

export function DeviceFinder() {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const matches = findModels(query);
  return (
    <div className="space-y-3 text-sm">
      <label htmlFor="device-model" className="font-medium">
        {t("devices.finder.label")}
      </label>
      <div className="relative mt-1.5 max-w-md">
        <SearchIcon className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input id="device-model" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={60} autoComplete="off" placeholder={t("devices.finder.ph")} className="h-10 ps-8" />
      </div>
      <div aria-live="polite">
        {matches.length > 0 ? (
          <ul className="divide-y rounded-lg border">
            {matches.map((m) => {
              const { Icon, color } = LOOK[m.level];
              return (
                <li key={`${m.brand} ${m.model}`} className="flex gap-3 p-3">
                  <Icon className={cn("mt-0.5 size-4 shrink-0", color)} />
                  <div className="min-w-0">
                    <p className="font-medium">
                      <bdi>{m.brand}</bdi> · <bdi>{m.model ?? t("devices.finder.anyModel")}</bdi>
                    </p>
                    <p className={color}>{t(`devices.finder.${m.level}`)}</p>
                    {m.kind ? <p className="text-muted-foreground">{t("devices.finder.choose", { kind: t(`devices.kinds.${m.kind}`) })}</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : query.trim().length >= 2 ? (
          <p className="rounded-lg border p-3 text-muted-foreground">{t("devices.finder.unknown")}</p>
        ) : null}
      </div>
      <div className="space-y-2">
        <h3 className="font-medium">{t("devices.finder.all")}</h3>
        <div className="divide-y rounded-lg border">
          {BRANDS.map(({ brand, groups }) => {
            const { Icon, color } = LOOK[groups[0].level];
            return (
              <details key={brand} className="group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
                  <Icon className={cn("size-4 shrink-0", color)} />
                  <bdi className="flex-1 font-medium">{brand}</bdi>
                  <ChevronDownIcon className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <div className="space-y-3 px-3 pb-3">
                  {groups.map((g) => (
                    <div key={g.level} className="space-y-1">
                      <p className={LOOK[g.level].color}>{t(`devices.finder.${g.level}`)}</p>
                      {g.kind ? <p className="text-muted-foreground">{t("devices.finder.choose", { kind: t(`devices.kinds.${g.kind}`) })}</p> : null}
                      {g.models.length ? (
                        <p dir="ltr" className="text-start text-xs leading-relaxed text-muted-foreground rtl:text-right">
                          {g.models.join(" · ")}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </details>
            );
          })}
        </div>
      </div>
      <p className="text-muted-foreground">{t("devices.finder.note")}</p>
    </div>
  );
}
