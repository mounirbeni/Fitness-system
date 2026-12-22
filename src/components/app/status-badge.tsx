import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { ClientStatus } from "@/server/queries";

const STYLES: Record<ClientStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  expiring: "bg-amber-50 text-amber-800 ring-amber-600/25",
  expired: "bg-red-50 text-red-700 ring-red-600/20",
  frozen: "bg-sky-50 text-sky-700 ring-sky-600/20",
  upcoming: "bg-violet-50 text-violet-700 ring-violet-600/20",
  none: "bg-muted text-muted-foreground ring-border",
  archived: "bg-muted text-muted-foreground ring-border",
};

export function StatusBadge({ status, className }: { status: ClientStatus; className?: string }) {
  const t = useTranslations();
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset", STYLES[status], className)}>
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {t(`status.${status}`)}
    </span>
  );
}
