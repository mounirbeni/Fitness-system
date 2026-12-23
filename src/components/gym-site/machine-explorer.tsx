"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { GemIcon } from "lucide-react";
import type { PhotoZone } from "@/lib/gym-photos";
import { cn } from "@/lib/utils";
import { BodyMap } from "./body-map";

export type Machine = { id: string; zone: PhotoZone; src: string; name: string; model: string | null; rare: boolean };
type Pick = PhotoZone | "all" | "rare";

/** Touch a muscle, see the machines that train it. */
export function MachineExplorer({ machines, card, chip }: { machines: Machine[]; card: string; chip: string }) {
  const t = useTranslations();
  const [pick, setPick] = useState<Pick>("all");
  const zones = [...new Set(machines.map((m) => m.zone))];
  const rare = machines.filter((m) => m.rare);
  const zone = (z: PhotoZone) => t(`site.photos.zones.${z}`);
  const shown = pick === "all" ? machines : pick === "rare" ? rare : machines.filter((m) => m.zone === pick);
  const tabs: { id: Pick; label: string; n: number }[] = [
    { id: "all", label: t("site.public.pro.machinesAll"), n: machines.length },
    ...(rare.length ? [{ id: "rare" as const, label: t("site.photos.rareBadge"), n: rare.length }] : []),
    ...zones.map((z) => ({ id: z, label: zone(z), n: machines.filter((m) => m.zone === z).length })),
  ];
  return (
    <div className="grid gap-10 lg:grid-cols-[340px_1fr] lg:gap-14">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <BodyMap available={zones} active={pick === "all" || pick === "rare" ? null : pick} onPick={(z) => setPick(z === pick ? "all" : z)} label={zone} className="mx-auto h-72 max-w-xs sm:h-96" />
        <p className="mt-5 text-center text-sm text-white/70">{t("site.public.pro.machinesTouch")}</p>
      </div>
      <div className="min-w-0">
        <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {tabs.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={x.id === pick}
              onClick={() => setPick(x.id)}
              className={cn(
                "inline-flex h-11 shrink-0 items-center gap-2 border px-4 text-sm font-medium transition-colors",
                chip,
                x.id === pick ? "border-primary bg-primary text-primary-foreground" : "border-white/20 text-white/80 hover:border-white/50 hover:text-white",
              )}
            >
              {x.id === "rare" ? <GemIcon className="size-4" /> : null}
              {x.label}
              <span className="tabular opacity-70">{x.n}</span>
            </button>
          ))}
        </div>
        <div aria-live="polite" className="grid grid-cols-2 gap-3 sm:gap-4">
          {shown.map((m, i) => {
            // All: a big first picture, and an odd one out at the end takes the full width too.
            // One muscle: tall pictures, so that no machine is cut off.
            const all = pick === "all";
            const wide = all ? i === 0 || (shown.length % 2 === 0 && i === shown.length - 1) : i === 0 && shown.length % 2 === 1;
            return (
              <figure
                key={`${pick}-${m.id}`}
                className={cn(
                  "pop-card group relative isolate flex overflow-hidden bg-neutral-900",
                  card,
                  wide && "col-span-2",
                  all ? (wide ? "aspect-[16/10]" : "aspect-[4/5] sm:aspect-[4/3]") : wide ? "aspect-[4/5] sm:aspect-square" : "aspect-[3/4]",
                )}
                style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={m.src} alt={m.name} loading="lazy" decoding="async" className="absolute inset-0 -z-20 size-full object-cover transition-transform duration-700 group-hover:scale-105" />
                <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                {m.rare ? (
                  <span className={cn("absolute start-3 top-3 inline-flex items-center gap-1.5 bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground", chip)}>
                    <GemIcon className="size-3.5" />
                    {t("site.photos.rareBadge")}
                  </span>
                ) : null}
                <figcaption className="mt-auto grid justify-items-start gap-0.5 p-4 sm:p-6">
                  <span className={cn("font-display leading-tight font-extrabold", wide && i === 0 ? "text-3xl sm:text-5xl" : "text-xl sm:text-3xl")}>{m.name}</span>
                  {m.model ? <bdi className="text-sm text-white/80">{m.model}</bdi> : null}
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </div>
  );
}
