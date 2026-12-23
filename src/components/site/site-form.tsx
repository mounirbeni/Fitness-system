"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Field, SubmitButton, useFormAction } from "@/components/forms/form";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { SiteFacts } from "@/lib/site-facts";
import { saveSiteAction } from "@/server/actions/site";

export type SiteValues = {
  enabled: boolean;
  slug: string;
  tagline: string | null;
  about: string | null;
  hours: string | null;
  whatsapp: string | null;
  instagram: string | null;
  facebook: string | null;
  tiktok: string | null;
  showPrices: boolean;
  separateHalls: boolean;
  facts: SiteFacts;
};

function Area({ label, name, defaultValue, error, hint, rows = 4, placeholder, maxLength }: { label: string; name: string; defaultValue: string; error?: string; hint?: string; rows?: number; placeholder?: string; maxLength: number }) {
  const t = useTranslations();
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={`f-${name}`}>{label}</Label>
      <Textarea id={`f-${name}`} name={name} rows={rows} defaultValue={defaultValue} placeholder={placeholder} maxLength={maxLength} aria-invalid={!!error || undefined} />
      {error ? (
        <p className="text-xs font-medium text-destructive">{t.has(`validation.${error}`) ? t(`validation.${error}`) : t("validation.invalid")}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export function SiteForm({ site, baseUrl, gymPhone, premium }: { site: SiteValues; baseUrl: string; gymPhone: string | null; premium: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const { formProps, pending, fieldErrors } = useFormAction(saveSiteAction, {
    successMessage: t("common.saved"),
    onSuccess: () => router.refresh(),
  });
  return (
    <form {...formProps} className="grid gap-5">
      <label className="flex items-start gap-3 rounded-xl border bg-muted/40 p-4">
        <Switch name="enabled" defaultChecked={site.enabled} value="on" />
        <span className="grid gap-0.5">
          <span className="cursor-pointer text-sm font-medium">{t("site.publish")}</span>
          <span className="text-xs text-muted-foreground">{t("site.publishHint")}</span>
        </span>
      </label>

      <div className="grid gap-1.5">
        <Label htmlFor="f-slug">{t("site.address")}</Label>
        <div dir="ltr" className="flex items-stretch overflow-hidden rounded-lg border bg-background focus-within:ring-3 focus-within:ring-ring/50">
          <span className="flex items-center border-e bg-muted px-3 text-xs text-muted-foreground select-none" dir="ltr">
            {baseUrl.replace(/^https?:\/\//, "")}/
          </span>
          <input
            id="f-slug"
            name="slug"
            required
            defaultValue={site.slug}
            maxLength={40}
            pattern="[A-Za-z0-9\-]{3,40}"
            className="h-9 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none"
            aria-invalid={!!fieldErrors.slug || undefined}
            dir="ltr"
          />
        </div>
        {fieldErrors.slug ? (
          <p className="text-xs font-medium text-destructive">{t(`validation.${fieldErrors.slug}`)}</p>
        ) : (
          <p className="text-xs text-muted-foreground">{t("site.addressHint")}</p>
        )}
      </div>

      <Field label={t("site.tagline")} name="tagline" defaultValue={site.tagline ?? ""} maxLength={120} placeholder={t("site.taglinePh")} error={fieldErrors.tagline} />
      <Area label={t("site.about")} name="about" defaultValue={site.about ?? ""} maxLength={1200} rows={5} placeholder={t("site.aboutPh")} error={fieldErrors.about} />
      <Area label={t("site.hours")} name="hours" defaultValue={site.hours ?? ""} maxLength={600} rows={4} placeholder={t("site.hoursPh")} hint={t("site.hoursHint")} error={fieldErrors.hours} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("site.whatsapp")} name="whatsapp" type="tel" defaultValue={site.whatsapp ?? ""} placeholder={gymPhone ?? "06 12 34 56 78"} hint={t("site.whatsappHint")} error={fieldErrors.whatsapp} />
        <Field label="Instagram" name="instagram" defaultValue={site.instagram ? `@${site.instagram}` : ""} placeholder="@monclub" error={fieldErrors.instagram} />
        {premium ? (
          <>
            <Field label="Facebook" name="facebook" dir="ltr" defaultValue={site.facebook ? `facebook.com/${site.facebook}` : ""} placeholder="facebook.com/monclub" error={fieldErrors.facebook} />
            <Field label="TikTok" name="tiktok" dir="ltr" defaultValue={site.tiktok ? `@${site.tiktok}` : ""} placeholder="@monclub" error={fieldErrors.tiktok} />
          </>
        ) : null}
      </div>

      <label className="flex items-start gap-3 rounded-xl border p-4">
        <Switch name="showPrices" defaultChecked={site.showPrices} value="on" />
        <span className="grid gap-0.5">
          <span className="cursor-pointer text-sm font-medium">{t("site.showPrices")}</span>
          <span className="text-xs text-muted-foreground">{t("site.showPricesHint")}</span>
        </span>
      </label>

      {premium ? (
        <fieldset className="grid gap-4 rounded-xl border p-4">
          <legend className="px-1 text-sm font-medium">{t("site.facts.title")}</legend>
          <p className="text-xs text-muted-foreground">{t("site.facts.hint")}</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("site.facts.machines")} name="machines" inputMode="numeric" defaultValue={site.facts.machines ?? ""} error={fieldErrors.machines} />
            <Field label={t("site.facts.area")} name="area" inputMode="numeric" defaultValue={site.facts.area ?? ""} error={fieldErrors.area} />
            <Field label={t("site.facts.since")} name="since" inputMode="numeric" defaultValue={site.facts.since ?? ""} error={fieldErrors.since} />
          </div>
          <div className="grid gap-1">
            <Field label={t("site.facts.yearSpots")} name="yearSpots" inputMode="numeric" defaultValue={site.facts.yearSpots ?? ""} error={fieldErrors.yearSpots} />
            <p className="text-xs text-muted-foreground">{t("site.facts.yearSpotsHint")}</p>
          </div>
          <label className="flex items-start gap-3">
            <Switch name="rare" defaultChecked={site.facts.rare} value="on" />
            <span className="grid gap-0.5">
              <span className="cursor-pointer text-sm font-medium">{t("site.facts.rare")}</span>
              <span className="text-xs text-muted-foreground">{t("site.facts.rareHint")}</span>
            </span>
          </label>
        </fieldset>
      ) : null}

      {premium ? (
        <label className="flex items-start gap-3 rounded-xl border p-4">
          <Switch name="separateHalls" defaultChecked={site.separateHalls} value="on" />
          <span className="grid gap-0.5">
            <span className="cursor-pointer text-sm font-medium">{t("site.separateHalls")}</span>
            <span className="text-xs text-muted-foreground">{t("site.separateHallsHint")}</span>
          </span>
        </label>
      ) : null}

      <div>
        <SubmitButton pending={pending}>{t("common.save")}</SubmitButton>
      </div>
    </form>
  );
}
