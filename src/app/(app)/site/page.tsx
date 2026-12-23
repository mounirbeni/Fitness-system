import Link from "next/link";
import { getTranslations } from "next-intl/server";
import QRCode from "qrcode";
import { EyeIcon, ExternalLinkIcon, GlobeIcon, ImagesIcon, LanguagesIcon, PaletteIcon, SparklesIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { CopyLinkButton } from "@/components/site/copy-link";
import { SiteForm } from "@/components/site/site-form";
import { PhotoManager } from "@/components/site/photo-manager";
import { TranslationEditor } from "@/components/site/translation-editor";
import { LOCALES } from "@/i18n/config";
import { parseFacts } from "@/lib/site-facts";
import { parseTranslations } from "@/lib/site-i18n";
import { DesignEditor } from "@/components/site/design-editor";
import { parseBrand } from "@/lib/brand-schema";
import { BRAND_PALETTES } from "@/lib/gym-colors";
import { parseDesign } from "@/lib/site-design";
import { appUrl } from "@/lib/auth";
import { requirePagePermission } from "@/lib/context";
import { cn } from "@/lib/utils";
import { getSiteSettings, listGymPhotos } from "@/server/queries/site";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.site") };
}

export default async function SitePage() {
  const ctx = await requirePagePermission("settings.manage");
  const t = await getTranslations();
  const [site, photos] = await Promise.all([getSiteSettings(ctx), ctx.gym.premium ? listGymPhotos(ctx.gym.id) : null]);
  const design = parseDesign(site.design);
  const originals = { city: ctx.gym.city, address: ctx.gym.address, tagline: site.tagline, about: site.about, hours: site.hours, cta: design.cta, highlights: design.highlights };
  const url = `${appUrl}/${ctx.gym.slug}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
  const live = site.enabled && ctx.writable;
  const initialBrand = parseBrand(ctx.gym.brand) ?? (BRAND_PALETTES.find((p) => p.id === ctx.gym.theme) ?? BRAND_PALETTES[0]).brand;

  return (
    <div>
      <PageHeader title={t("nav.site")} description={t("site.subtitle")} />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader>
            <CardTitle>{t("site.content")}</CardTitle>
            <CardDescription>{t("site.contentDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            <SiteForm
              baseUrl={appUrl}
              gymPhone={ctx.gym.phone}
              premium={ctx.gym.premium}
              site={{ ...site, facts: parseFacts(site.facts), slug: ctx.gym.slug }}
            />
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <GlobeIcon className="size-4" />
                  {t("site.yourSite")}
                </CardTitle>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
                    live ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground",
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", live ? "bg-emerald-500" : "bg-muted-foreground/60")} />
                  {live ? t("site.statusLive") : t("site.statusDraft")}
                </span>
              </div>
              {!ctx.writable ? <CardDescription className="text-destructive">{t("site.offlineBilling")}</CardDescription> : null}
            </CardHeader>
            <CardContent className="grid gap-4">
              <p className="truncate rounded-lg bg-muted px-3 py-2 font-mono text-xs" dir="ltr" title={url}>
                {url}
              </p>
              <div className="flex flex-wrap gap-2">
                <CopyLinkButton url={url} />
                <Link
                  href={live ? `/${ctx.gym.slug}` : `/g/${ctx.gym.slug}?preview=1`}
                  target="_blank"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  {live ? <ExternalLinkIcon /> : <EyeIcon />}
                  {live ? t("site.open") : t("site.preview")}
                </Link>
              </div>
              <div className="flex items-center gap-4 rounded-xl border p-3">
                <div className="size-24 shrink-0 rounded-md bg-white p-1.5 text-black [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} />
                <p className="text-xs text-muted-foreground">{t("site.qrHint")}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PaletteIcon className="size-4" />
                {t("site.identity")}
              </CardTitle>
              <CardDescription>{t("site.identityDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-4">
              {site.hasLogo ? (
                <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border bg-white p-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/gym/logo?v=${site.logoVersion}`} alt="" className="max-h-full max-w-full object-contain" />
                </span>
              ) : (
                <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-primary text-xl font-bold text-primary-foreground">
                  {ctx.gym.name.trim().charAt(0).toUpperCase()}
                </span>
              )}
              <Link href="/settings" className={buttonVariants({ variant: "outline", size: "sm" })}>
                {t(site.hasLogo ? "site.identityEdit" : "site.identityAdd")}
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>

      {ctx.gym.premium ? (
        <Card id="translations" className="mt-6 scroll-mt-20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LanguagesIcon className="size-4" />
              {t("site.translations.title")}
            </CardTitle>
            <CardDescription>{t("site.translations.desc")}</CardDescription>
          </CardHeader>
          <CardContent>
            {/* Remounted when the original texts change, so that no field is left behind. */}
            <TranslationEditor key={JSON.stringify(originals)} originals={originals} translations={parseTranslations(site.translations)} locales={LOCALES.filter((l) => l !== ctx.gym.locale)} />
          </CardContent>
        </Card>
      ) : null}

      {photos ? (
        <Card id="photos" className="mt-6 scroll-mt-20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ImagesIcon className="size-4" />
              {t("site.photos.title")}
            </CardTitle>
            <CardDescription>{t("site.photos.desc")}</CardDescription>
          </CardHeader>
          <CardContent>
            <PhotoManager photos={photos} />
          </CardContent>
        </Card>
      ) : null}

      <Card id="design" className="mt-6 scroll-mt-20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SparklesIcon className="size-4" />
            {t("design.title")}
          </CardTitle>
          <CardDescription>{t("design.subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <DesignEditor slug={ctx.gym.slug} initialBrand={initialBrand} initialDesign={design} />
        </CardContent>
      </Card>
    </div>
  );
}
