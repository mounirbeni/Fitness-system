import type { PhotoZone } from "@/lib/gym-photos";
import { cn } from "@/lib/utils";
import { BACK, FRONT } from "./body-shapes";

/**
 * Front and back of the body. With `onPick`, the muscles that have machines can be chosen;
 * without it the drawing is decoration and the muscles light up in turn.
 */
export function BodyMap({ available, active, onPick, label, className }: { available?: readonly PhotoZone[]; active?: PhotoZone | null; onPick?: (z: PhotoZone) => void; label?: (z: PhotoZone) => string; className?: string }) {
  let turn = 0;
  return (
    <div dir="ltr" className={cn("flex justify-center gap-4 sm:gap-8", className)} aria-hidden={!onPick || undefined}>
      {[FRONT, BACK].map((side, i) => (
        <svg key={i} viewBox="0 0 100 222" className="body-map h-full min-w-0 flex-1 overflow-visible">
          {side.map(({ zone, shapes }, k) => {
            const polygons = shapes.map((points) => <polygon key={points} points={points} />);
            if (!zone) return <g key={k}>{polygons}</g>;
            if (!onPick) return <g key={k} className="muscle-turn" style={{ animationDelay: `${turn++ * 0.7}s` }}>{polygons}</g>;
            if (!available?.includes(zone)) return <g key={k}>{polygons}</g>;
            const pick = () => onPick(zone);
            return (
              <g
                key={k}
                role="button"
                // The same muscle appears on both sides: one stop for the keyboard is enough.
                tabIndex={i === 0 || !FRONT.some((p) => p.zone === zone) ? 0 : -1}
                aria-label={label?.(zone)}
                aria-pressed={active === zone}
                data-active={active === zone || undefined}
                className="muscle"
                onClick={pick}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  pick();
                }}
              >
                {polygons}
              </g>
            );
          })}
        </svg>
      ))}
    </div>
  );
}
