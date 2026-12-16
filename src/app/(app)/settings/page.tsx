import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SettingsForm } from "@/components/settings/settings-form";
import { LogoPicker } from "@/components/settings/logo-picker";
import { getGymLogoInfo } from "@/server/queries/site";
import { requirePagePermission } from "@/lib/context";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.settings") };
}

export default async function SettingsPage() {
  const ctx = await requirePagePermission("settings.manage");
  const t = await getTranslations();
  const logo = await getGymLogoInfo(ctx.gym.id);
  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.settings")} description={t("settings.subtitle")} />
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.logo")}</CardTitle>
          <CardDescription>{t("settings.logoDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <LogoPicker name={ctx.gym.name} initialUrl={logo.hasLogo ? `/api/gym/logo?v=${logo.logoVersion}` : null} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.gymInfo")}</CardTitle>
          <CardDescription>{t("settings.gymInfoDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <SettingsForm gym={ctx.gym} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.regional")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm sm:grid-cols-3">
          <p>
            <span className="text-muted-foreground">{t("settings.currency")}: </span>
            <span className="font-medium">MAD (DH)</span>
          </p>
          <p>
            <span className="text-muted-foreground">{t("settings.timezone")}: </span>
            <span className="font-medium">{ctx.gym.timezone}</span>
          </p>
          <p>
            <span className="text-muted-foreground">{t("settings.publicId")}: </span>
            <span className="font-mono text-xs">{ctx.gym.slug}</span>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
