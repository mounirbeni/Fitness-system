import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { QuoteForm } from "@/components/quote-form";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("quote.title"), description: t("quote.subtitle") };
}

export default async function QuotePage() {
  const t = await getTranslations();
  return (
    <div className="min-h-svh bg-muted/30">
      <header className="mx-auto flex max-w-xl items-center justify-between p-6">
        <Link href="/">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LocaleSwitcher />
        </div>
      </header>
      <main className="mx-auto max-w-xl space-y-6 px-6 pb-16 pt-4">
        <div className="space-y-2">
          <h1 className="font-display text-5xl leading-none font-extrabold tracking-tight uppercase">{t("quote.title")}</h1>
          <p className="text-muted-foreground">{t("quote.subtitle")}</p>
        </div>
        <section className="rounded-2xl border bg-card p-6 shadow-sm">
          <QuoteForm />
        </section>
      </main>
    </div>
  );
}
