import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";
import { mailEnabled } from "@/lib/mail";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("auth.forgotTitle"), robots: { index: false } };
}

export default async function ForgotPasswordPage() {
  if (!mailEnabled) redirect("/sign-in");
  const t = await getTranslations();
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-display text-5xl leading-none font-extrabold tracking-tight uppercase">{t("auth.forgotTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("auth.forgotSubtitle")}</p>
      </div>
      <ForgotPasswordForm />
    </div>
  );
}
