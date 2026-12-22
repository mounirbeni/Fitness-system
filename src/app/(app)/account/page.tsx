import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/page-header";
import { AccountNameForm, ChangePasswordForm, ResendVerificationForm } from "@/components/account/account-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getGymContext } from "@/lib/context";
import { mailEnabled } from "@/lib/mail";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.account") };
}

export default async function AccountPage() {
  const { user } = await getGymContext();
  const t = await getTranslations();
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title={t("nav.account")} description={user.email} />
      <Card>
        <CardHeader>
          <CardTitle>{t("account.profile")}</CardTitle>
        </CardHeader>
        <CardContent>
          <AccountNameForm name={user.name} />
        </CardContent>
      </Card>
      {mailEnabled && !user.emailVerified ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("account.verify")}</CardTitle>
            <CardDescription>{t("account.verifyDesc", { email: user.email })}</CardDescription>
          </CardHeader>
          <CardContent>
            <ResendVerificationForm />
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("account.password")}</CardTitle>
          <CardDescription>{t("account.passwordDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
