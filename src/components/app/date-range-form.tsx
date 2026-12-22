import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Plain GET form: the chosen period lives in the URL. */
export function DateRangeForm({ action, from, to, max, className }: { action: string; from: string; to: string; max: string; className?: string }) {
  const t = useTranslations();
  const input = "h-8 min-w-0 rounded-lg border bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
  return (
    <form action={action} className={cn("flex items-center gap-1.5 text-xs", className)}>
      <input type="date" name="from" required defaultValue={from} max={max} aria-label={t("common.fromDate")} className={input} />
      <span aria-hidden>{t("common.arrow")}</span>
      <input type="date" name="to" required defaultValue={to} max={max} aria-label={t("common.toDate")} className={input} />
      <Button type="submit" variant="outline" size="sm">
        {t("common.show")}
      </Button>
    </form>
  );
}
