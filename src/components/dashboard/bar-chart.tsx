"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Single-series column chart: one hue (the gym theme's --chart-1, each validated in src/lib/themes.ts), ≤24px bars with a
 * 4px rounded data end, 2px gaps, hairline baseline, per-bar hover tooltip,
 * and an sr-only table view for screen readers.
 */
export function BarChart({
  data,
  label,
  tickEvery = 1,
  height = 160,
  highlightLast = false,
  caption,
}: {
  /** `display` is the pre-formatted value (computed on the server — functions can't cross to the client). */
  data: { key: string; label: string; value: number; display: string; tooltipLabel?: string }[];
  label: string;
  tickEvery?: number;
  height?: number;
  highlightLast?: boolean;
  caption?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const active = hover ?? (highlightLast ? data.length - 1 : null);

  return (
    <figure dir="ltr" className="relative" aria-label={label}>
      <div className="relative flex items-end gap-[2px]" style={{ height }} onMouseLeave={() => setHover(null)}>
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-border" />
        {data.map((d, i) => {
          const h = d.value === 0 ? 0 : Math.max(3, (d.value / max) * (height - 8));
          return (
            <div
              key={d.key}
              className="group relative flex h-full flex-1 items-end justify-center"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              tabIndex={0}
              aria-label={`${d.tooltipLabel ?? d.label}: ${d.display}`}
            >
              <div
                className={cn("w-full max-w-6 rounded-t-[4px] transition-colors", active === i ? "bg-[var(--chart-1-strong)]" : "bg-chart-1")}
                style={{ height: h }}
              />
            </div>
          );
        })}
        {active !== null && data[active] ? (
          <div
            className="pointer-events-none absolute -top-2 z-10 whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs shadow-sm"
            // Shifted by its own position (0% at the left edge, 100% at the right): never cut off.
            style={{ left: `${((active + 0.5) / data.length) * 100}%`, translate: `${-((active + 0.5) / data.length) * 100}% -100%` }}
          >
            <bdi className="text-muted-foreground">{data[active].tooltipLabel ?? data[active].label}</bdi>{" "}
            <bdi className="font-semibold tabular">{data[active].display}</bdi>
          </div>
        ) : null}
      </div>
      <div className="mt-1.5 flex gap-[2px] text-[10px] text-muted-foreground">
        {data.map((d, i) => (
          <span key={d.key} className="flex-1 text-center tabular">
            {i % tickEvery === 0 ? d.label : ""}
          </span>
        ))}
      </div>
      {caption ? <figcaption className="sr-only">{caption}</figcaption> : null}
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.tooltipLabel ?? d.label}</th>
              <td>{d.display}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
