import Link from "next/link";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";

export function NotFoundScreen({ homeHref }: { homeHref: string }) {
  const t = useTranslations();
  return (
    <div className="flex flex-1 items-center justify-center p-6 py-20">
      <div className="max-w-md space-y-4 text-center">
        <p className="font-display text-7xl leading-none font-extrabold text-primary">404</p>
        <h1 className="font-display text-3xl font-extrabold tracking-tight uppercase">{t("notFound.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("notFound.text")}</p>
        <Link href={homeHref} className={buttonVariants()}>
          {t("errorPage.home")}
        </Link>
      </div>
    </div>
  );
}
