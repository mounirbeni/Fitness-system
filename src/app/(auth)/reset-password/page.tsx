import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ResetPasswordForm } from "@/components/auth/auth-forms";

export async function generateMetadata() {
  const t = await getTranslations();
  // The address holds the one-time token: never send it to another page.
  return { title: t("auth.resetTitle"), robots: { index: false }, referrer: "no-referrer" as const };
}

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !token) redirect("/forgot-password");
  const t = await getTranslations();
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-display text-5xl leading-none font-extrabold tracking-tight uppercase">{t("auth.resetTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("auth.resetSubtitle")}</p>
      </div>
      <ResetPasswordForm token={token} />
    </div>
  );
}
