import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

/** "Page 2 of 9" with previous/next links. Renders nothing for a single page. */
export function Pager({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  const t = useTranslations();
  if (pages <= 1) return null;
  const arrow = (to: number, label: string, icon: React.ReactNode) =>
    to < 1 || to > pages ? (
      <span aria-hidden className={buttonVariants({ variant: "outline", size: "sm", className: "pointer-events-none opacity-50" })}>
        {icon}
      </span>
    ) : (
      <Link href={href(to)} aria-label={label} className={buttonVariants({ variant: "outline", size: "sm" })}>
        {icon}
      </Link>
    );
  return (
    <nav className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
      <span>{t("common.pageOf", { page, pages })}</span>
      <div className="flex gap-2">
        {arrow(page - 1, t("common.previous"), <ChevronLeftIcon />)}
        {arrow(page + 1, t("common.next"), <ChevronRightIcon />)}
      </div>
    </nav>
  );
}
