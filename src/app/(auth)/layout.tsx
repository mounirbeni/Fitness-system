import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ShieldCheckIcon, WalletIcon, QrCodeIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { LocaleSwitcher } from "@/components/app/locale-switcher";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const t = await getTranslations();
  const points = [
    { icon: WalletIcon, title: t("auth.side.p1t"), text: t("auth.side.p1") },
    { icon: QrCodeIcon, title: t("auth.side.p2t"), text: t("auth.side.p2") },
    { icon: ShieldCheckIcon, title: t("auth.side.p3t"), text: t("auth.side.p3") },
  ];
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex lg:flex-col">
        <div aria-hidden className="zellige absolute inset-0 opacity-[0.07]" />
        <Link href="/" className="relative">
          <Logo light />
        </Link>
        <div className="relative mt-auto max-w-md space-y-8">
          <h2 className="text-3xl font-semibold leading-tight text-white">{t("auth.side.title")}</h2>
          <ul className="space-y-5">
            {points.map((p) => (
              <li key={p.title} className="flex gap-3">
                <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-sidebar-accent text-sidebar-primary">
                  <p.icon className="size-4.5" />
                </span>
                <div>
                  <p className="font-medium text-white">{p.title}</p>
                  <p className="text-sm text-sidebar-foreground/75">{p.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-10 text-xs text-sidebar-foreground/50">{t("auth.side.footer")}</p>
      </aside>
      <main className="flex flex-col p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="lg:invisible">
            <Logo />
          </Link>
          <LocaleSwitcher />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
