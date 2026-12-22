"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangleIcon, CheckCircle2Icon, SearchIcon, XCircleIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { findModels } from "@/lib/device-models";
import { cn } from "@/lib/utils";

const LOOK = {
  documented: { Icon: CheckCircle2Icon, color: "text-emerald-700" },
  check: { Icon: AlertTriangleIcon, color: "text-amber-700" },
  none: { Icon: XCircleIcon, color: "text-red-700" },
} as const;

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
      <p className="text-muted-foreground">{t("devices.finder.note")}</p>
    </div>
  );
}
