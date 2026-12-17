import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** The MBNFit "M" monogram. The body takes the current text colour; the bar stays brand red. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="-8 -8 583 586" aria-hidden className={cn("size-7 shrink-0", className)}>
      <path d="M0 0L110 68.8L110 570L0 570ZM102 63.8L270.1 168.8L170 231.3L102 188.8ZM160 254L567 0L567 125L160 379ZM457 397.8L567 329L567 570L457 570Z" fill="currentColor" />
      <path d="M160 444L567 190L567 315L160 569Z" fill="#e11d24" />
    </svg>
  );
}

/** The logo wordmark, always in capitals: "MBN" in the text colour, "FIT" in brand red. */
export function BrandName({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={className} aria-label={BRAND.name}>
      <span aria-hidden>MBN</span>
      <span aria-hidden className={light ? "text-[#ff4a3d]" : "text-primary"}>
        FIT
      </span>
    </span>
  );
}

export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", light && "text-white", className)}>
      <LogoMark />
      <BrandName className="text-lg" light={light} />
    </span>
  );
}
