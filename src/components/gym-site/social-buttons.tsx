import type { Social } from "@/lib/site";
import { cn } from "@/lib/utils";

const PATHS = {
  instagram:
    "M7.8 2h8.4A5.8 5.8 0 0 1 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8A5.8 5.8 0 0 1 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2Zm0 2A3.8 3.8 0 0 0 4 7.8v8.4A3.8 3.8 0 0 0 7.8 20h8.4a3.8 3.8 0 0 0 3.8-3.8V7.8A3.8 3.8 0 0 0 16.2 4H7.8Zm9.45 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  facebook: "M13.5 22v-8h2.7l.5-3.3h-3.2V8.6c0-.9.4-1.8 1.9-1.8h1.5V4a18 18 0 0 0-2.6-.2c-2.7 0-4.4 1.6-4.4 4.5v2.4H7V14h2.9v8h3.6Z",
  tiktok: "M16.6 2h-3.4v13.4a2.8 2.8 0 1 1-2.8-2.8c.3 0 .6 0 .8.1V9.2a6.3 6.3 0 1 0 5.4 6.2V8.6a8 8 0 0 0 4.6 1.5V6.7a4.6 4.6 0 0 1-4.6-4.7Z",
};

/** Round icon buttons to the gym's pages. The address itself is never written out. */
export function SocialButtons({ links, onDark, className }: { links: readonly Social[]; onDark?: boolean; className?: string }) {
  if (!links.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-2.5", className)}>
      {links.map((l) => (
        <a
          key={l.id}
          href={l.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={l.label}
          title={l.label}
          className={cn(
            "grid size-11 place-items-center rounded-full border transition-all hover:-translate-y-0.5 hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none",
            onDark ? "border-white/25 bg-black/30 text-white backdrop-blur" : "bg-card text-foreground",
          )}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="size-5">
            <path d={PATHS[l.id]} />
          </svg>
        </a>
      ))}
    </div>
  );
}
