import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { SignUpForm } from "@/components/auth/auth-forms";
import { getSession } from "@/lib/session";
import { safeRedirectPath } from "@/lib/safe-redirect";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("auth.createAccount") };
}

export default async function SignUpPage({ searchParams }: PageProps<"/sign-up">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeRedirectPath(sp.next) : undefined;
  if (await getSession()) redirect(next ?? "/dashboard");
  const t = await getTranslations();
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-display text-5xl leading-none font-extrabold tracking-tight uppercase">{t("auth.signUpTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("auth.signUpSubtitle")}</p>
      </div>
      <SignUpForm next={next} />
    </div>
  );
}
