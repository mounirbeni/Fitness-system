"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CheckIcon } from "lucide-react";
import { ACTIVITY_IDS, type ActivityId } from "@/lib/activities";
import { cn } from "@/lib/utils";
import { ActivityIcon } from "./activity-icon";

/**
 * Multi-select of the activities a gym offers. Submits a single comma-separated
 * field (`activities`) so the server validates one value against the allow-list.
 */
export function ActivityPicker({
  defaultValue,
  error,
  name = "activities",
  narrow = false,
}: {
  defaultValue: readonly ActivityId[];
  error?: string;
  name?: string;
  /** Keep two columns at every width (for narrow containers). */
  narrow?: boolean;
}) {
  const t = useTranslations();
  const [selected, setSelected] = useState<ActivityId[]>([...defaultValue]);
  const toggle = (id: ActivityId) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : ACTIVITY_IDS.filter((a) => a === id || cur.includes(a))));
  return (
    <div className="grid gap-2">
      <input type="hidden" name={name} value={selected.join(",")} />
      <div role="group" aria-label={t("activities.title")} className={cn("grid grid-cols-2 gap-2", !narrow && "sm:grid-cols-3")}>
        {ACTIVITY_IDS.map((id) => {
          const on = selected.includes(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(id)}
              className={cn(
                "relative flex min-w-0 items-center gap-2 rounded-lg border py-2.5 pr-4 pl-2.5 text-left text-[13px] font-medium sm:text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                on ? "border-primary bg-primary/10 text-foreground" : "bg-background text-muted-foreground hover:border-foreground/20 hover:text-foreground",
              )}
            >
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-md sm:size-8", on ? "bg-primary text-primary-foreground" : "bg-muted")}>
                <ActivityIcon id={id} className="size-4" />
              </span>
              <span className="min-w-0 leading-tight break-words">{t(`activities.${id}`)}</span>
              {on ? <CheckIcon className="absolute top-1 right-1 size-3.5 text-primary" /> : null}
            </button>
          );
        })}
      </div>
      {error && selected.length === 0 ? (
        <p className="text-xs text-destructive" role="alert">
          {t(`validation.${error}`)}
        </p>
      ) : null}
    </div>
  );
}
