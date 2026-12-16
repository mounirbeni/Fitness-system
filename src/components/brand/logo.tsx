import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Geometric mark inspired by Moroccan zellige stars. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path
        d="M16 5.5l3.2 4.4 5.3-1.1-1.1 5.3 4.4 3.2-4.4 3.2 1.1 5.3-5.3-1.1L16 26.5l-3.2-4.4-5.3 1.1 1.1-5.3L4.2 16l4.4-3.2-1.1-5.3 5.3 1.1z"
        className="fill-primary-foreground/95"
      />
      <circle cx="16" cy="16" r="3.6" className="fill-primary" />
    </svg>
  );
}

export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <LogoMark />
      <span className={cn("text-lg", light && "text-white")}>{BRAND.name}</span>
    </span>
  );
}
