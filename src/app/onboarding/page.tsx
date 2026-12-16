import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CheckIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { CreateGymForm } from "@/components/onboarding/create-gym-form";
import { getMyGyms } from "@/lib/context";
import { requireUser } from "@/lib/session";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("onboarding.title") };
}

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const user = await requireUser();
  const sp = await searchParams;
  const gyms = await getMyGyms(user.id);
  if (gyms.length > 0 && sp.new !== "1") redirect("/dashboard");
  const t = await getTranslations();
  const perks = [t("onboarding.perk1"), t("onboarding.perk2"), t("onboarding.perk3")];
  return (
    <div className="min-h-svh bg-muted/30">
      <header className="mx-auto flex max-w-5xl items-center justify-between p-6">
        <Link href="/">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LocaleSwitcher />
        </div>
      </header>
      <main className="mx-auto grid max-w-5xl gap-10 px-6 pb-16 pt-6 lg:grid-cols-[1fr_420px] lg:pt-14">
        <section className="space-y-6">
          <p className="text-sm font-medium text-primary">{t("onboarding.hello", { name: user.name.split(" ")[0] })}</p>
          <h1 className="font-display text-5xl leading-none font-extrabold tracking-tight uppercase sm:text-6xl">{t("onboarding.title")}</h1>
          <p className="max-w-lg text-muted-foreground">{t("onboarding.subtitle")}</p>
          <ul className="space-y-3">
            {perks.map((p) => (
              <li key={p} className="flex items-center gap-2.5 text-sm">
                <span className="grid size-5 place-items-center rounded-full bg-primary/10 text-primary">
                  <CheckIcon className="size-3.5" />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-2xl border bg-card p-6 shadow-sm">
          <CreateGymForm />
        </section>
      </main>
    </div>
  );
}
