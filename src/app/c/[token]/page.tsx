import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { GymThemeStyle } from "@/components/app/gym-theme-style";
import { MemberCard } from "@/components/members/member-card";
import { PortalClasses, PortalEmails, PortalRenewal } from "@/components/portal/member-portal";
import { getPublicCard } from "@/server/queries/public-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  // The address is the member's key: never indexed, never sent to other sites.
  return { title: t("card.page.title"), robots: { index: false }, referrer: "no-referrer" };
}

/** A member's card on their phone, opened from the link the gym sent. No account needed. */
export default async function PublicCardPage({ params }: PageProps<"/c/[token]">) {
  const { token } = await params;
  const data = await getPublicCard(token);
  if (!data) notFound();
  const t = await getTranslations();
  return (
    <main className="min-h-svh bg-muted/40 px-5 py-8">
      <GymThemeStyle theme={data.gym.theme} brand={data.gym.brand} />
      <div className="mx-auto grid max-w-sm gap-6 text-center">
        {data.card.qrSvg ? (
          <>
            <h1 className="text-lg font-semibold">{t("card.page.show")}</h1>
            {/* White and large: easy to read for any scanner. */}
            <div className="mx-auto w-full max-w-72 rounded-3xl bg-white p-6 shadow-sm [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: data.card.qrSvg }} />
          </>
        ) : (
          <h1 className="text-lg font-semibold">{t("card.page.title")}</h1>
        )}
        <p className={data.daysLeft === null ? "font-semibold text-red-700" : "font-semibold"}>
          {data.daysLeft === null ? t("card.page.inactive") : t("card.page.days", { n: data.daysLeft })}
        </p>
        <MemberCard {...data.card} className="text-start" />
        {data.renewal ? <PortalRenewal token={token} plans={data.plans} {...data.renewal} /> : null}
        {data.classes.length ? <PortalClasses token={token} classes={data.classes} /> : null}
        <p className="text-xs text-muted-foreground">{t("card.page.save")}</p>
        {data.emails === null ? null : <PortalEmails token={token} on={data.emails} />}
      </div>
    </main>
  );
}
