import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { SignInForm } from "@/components/auth/auth-forms";
import { getSession } from "@/lib/session";
import { safeRedirectPath } from "@/lib/safe-redirect";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("auth.signIn") };
}

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeRedirectPath(sp.next) : undefined;
  if (await getSession()) redirect(next ?? "/dashboard");
  const t = await getTranslations();
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-display text-5xl leading-none font-extrabold tracking-tight uppercase">{t("auth.welcomeBack")}</h1>
        <p className="text-sm text-muted-foreground">{t("auth.signInSubtitle")}</p>
      </div>
      <SignInForm next={next} />
    </div>
  );
}
