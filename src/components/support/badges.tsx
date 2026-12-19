import { cn } from "@/lib/utils";
import type { TicketStatus } from "@/db/schema/support";

const STATUS: Record<TicketStatus, string> = {
  open: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300",
  answered: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300",
  closed: "bg-muted text-muted-foreground",
};

export function StatusPill({ status, label }: { status: TicketStatus; label: string }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", STATUS[status])}>{label}</span>;
}

export function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-xs whitespace-nowrap text-muted-foreground", className)}>{children}</span>;
}

export function UnreadDot({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
      <span className="size-2 rounded-full bg-primary" aria-hidden />
      {label}
    </span>
  );
}
