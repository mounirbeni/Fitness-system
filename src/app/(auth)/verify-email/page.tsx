import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { getSession } from "@/lib/session";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("auth.verifyTitle"), robots: { index: false } };
}

/** Where the link of the verification email ends, once Better Auth has checked it. */
export default async function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  const failed = Boolean((await searchParams).error);
  const session = await getSession();
  if (!failed && session && !session.user.emailVerified) redirect("/account");
  const t = await getTranslations();
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-display text-5xl leading-none font-extrabold tracking-tight uppercase">{failed ? t("auth.verifyFailedTitle") : t("auth.verifiedTitle")}</h1>
        <p className="text-sm text-muted-foreground">{failed ? t("auth.verifyFailedText") : t("auth.verifiedText")}</p>
      </div>
      <Link href={failed ? "/account" : "/dashboard"} className={buttonVariants({ className: "h-9 w-full" })}>
        {failed ? t("auth.verifyAgain") : t("auth.continue")}
      </Link>
    </div>
  );
}
