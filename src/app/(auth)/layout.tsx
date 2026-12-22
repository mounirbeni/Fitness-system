import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ShieldCheckIcon, WalletIcon, QrCodeIcon } from "lucide-react";
import { ClientMessages } from "@/i18n/client-messages";
import { Logo } from "@/components/brand/logo";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { ThemeToggle } from "@/components/app/theme-toggle";
import athletePhoto from "@/assets/photos/athlete.jpg";
import athleteWidePhoto from "@/assets/photos/athlete-wide.jpg";

const CLIENT_NAMESPACES = ["auth", "errors", "validation"];

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const t = await getTranslations();
  const points = [
    { icon: WalletIcon, title: t("auth.side.p1t"), text: t("auth.side.p1") },
    { icon: QrCodeIcon, title: t("auth.side.p2t"), text: t("auth.side.p2") },
    { icon: ShieldCheckIcon, title: t("auth.side.p3t"), text: t("auth.side.p3") },
  ];
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-neutral-950 p-10 text-white lg:flex lg:flex-col">
        <Image src={athletePhoto} alt="" fill quality={90} sizes="(min-width: 1024px) max(52vw, 80vh), 1px" className="object-cover object-top" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-neutral-950/65 to-transparent" />
        <div aria-hidden className="absolute top-0 start-0 h-32 w-72 bg-[radial-gradient(closest-side,rgb(10_10_10/0.95),rgb(10_10_10/0.7)_60%,transparent)]" />
        <div aria-hidden className="bg-grid absolute inset-0" />
        <div aria-hidden className="glow-red absolute -bottom-40 -start-32 size-[560px] opacity-50" />
        <div aria-hidden className="stripes absolute inset-y-0 end-0 w-24 opacity-60" />
        <Link href="/" className="relative">
          <Logo light />
        </Link>
        <div className="relative mt-auto max-w-md space-y-8">
          <h2 className="font-display text-5xl leading-[0.95] font-extrabold tracking-tight text-white uppercase">{t("auth.side.title")}</h2>
          <ul className="space-y-5">
            {points.map((p) => (
              <li key={p.title} className="flex gap-3">
                <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-red-600 text-white">
                  <p.icon className="size-4.5" />
                </span>
                <div>
                  <p className="font-medium text-white">{p.title}</p>
                  <p className="text-sm text-white/60">{p.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-10 text-xs text-white/40">{t("auth.side.footer")}</p>
      </aside>
      <main className="flex flex-col p-6 sm:p-10">
        {/* Phones and tablets: the photo becomes a banner that holds the top bar. */}
        <div className="relative -mx-6 -mt-6 h-60 overflow-hidden bg-neutral-950 sm:-mx-10 sm:-mt-10 sm:h-80 lg:hidden">
          <div aria-hidden className="absolute inset-x-0 top-14 bottom-0">
            <Image src={athleteWidePhoto} alt="" fill quality={90} sizes="(min-width: 1024px) 1px, 100vw" className="object-cover object-top" />
            <div className="absolute inset-0 bg-gradient-to-b from-neutral-950 to-transparent to-25%" />
          </div>
          <div className="relative flex items-center justify-between px-6 py-4 max-[359px]:px-3 sm:px-10">
            <Link href="/">
              <Logo light />
            </Link>
            <div className="flex items-center gap-2">
              <ThemeToggle dark />
              <LocaleSwitcher dark />
            </div>
          </div>
        </div>
        <div className="hidden items-center justify-end lg:flex">
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LocaleSwitcher />
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <ClientMessages namespaces={CLIENT_NAMESPACES}>{children}</ClientMessages>
        </div>
      </main>
    </div>
  );
}
