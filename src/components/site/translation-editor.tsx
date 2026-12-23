"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCall } from "@/components/forms/use-call";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { dirOf, type Locale } from "@/i18n/config";
import type { SiteTranslation, SiteTranslations } from "@/lib/site-i18n";
import { cn } from "@/lib/utils";
import { saveTranslationAction } from "@/server/actions/site";

export type Originals = {
  city: string | null;
  address: string | null;
  tagline: string | null;
  about: string | null;
  hours: string | null;
  cta: string | null;
  highlights: { title: string; text: string }[];
};
const NAMES: Record<Locale, string> = { fr: "Français", en: "English", ar: "العربية" };
const FIELDS = [
  ["city", 80],
  ["address", 200],
  ["tagline", 120],
  ["cta", 32],
  ["about", 1200],
  ["hours", 600],
] as const;

const start = (o: Originals, tr?: SiteTranslation): SiteTranslation => ({
  city: tr?.city ?? "",
  address: tr?.address ?? "",
  tagline: tr?.tagline ?? "",
  cta: tr?.cta ?? "",
  about: tr?.about ?? "",
  hours: tr?.hours ?? "",
  highlights: o.highlights.map((h) => ({ from: h.title, title: "", text: "", ...tr?.highlights.find((x) => x.from === h.title) })),
});

/** How many of the texts shown on the page are not translated yet. */
function missing(o: Originals, tr: SiteTranslation) {
  return FIELDS.filter(([f]) => o[f] && !tr[f].trim()).length + o.highlights.filter((h, i) => !tr.highlights[i].title.trim() || (h.text && !tr.highlights[i].text.trim())).length;
}

export function TranslationEditor({ originals, translations, locales }: { originals: Originals; translations: SiteTranslations; locales: Locale[] }) {
  const t = useTranslations();
  const router = useRouter();
  const { call, pending } = useCall();
  const [tab, setTab] = useState(locales[0]);
  const [values, setValues] = useState(() => Object.fromEntries(locales.map((l) => [l, start(originals, translations[l])])) as Record<Locale, SiteTranslation>);
  const v = values[tab];
  const patch = (p: Partial<SiteTranslation>) => setValues((all) => ({ ...all, [tab]: { ...all[tab], ...p } }));
  const row = (id: string, label: string, original: string, value: string, max: number, onChange: (s: string) => void) => {
    const props = { id, value, maxLength: max, dir: dirOf(tab), lang: tab, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
    return (
      <div key={id} className="grid gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        <p className="text-xs whitespace-pre-line text-muted-foreground">
          <bdi>{original}</bdi>
        </p>
        {max > 120 ? <Textarea rows={3} {...props} /> : <Input {...props} />}
      </div>
    );
  };
  return (
    <div className="grid gap-5">
      <div role="tablist" className="flex flex-wrap gap-2">
        {locales.map((l) => {
          const n = missing(originals, values[l]);
          return (
            <button
              key={l}
              type="button"
              role="tab"
              aria-selected={l === tab}
              onClick={() => setTab(l)}
              className={cn("inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium", l === tab ? "border-primary bg-primary/10" : "text-muted-foreground hover:text-foreground")}
            >
              {NAMES[l]}
              <span className={cn("text-xs", n ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400")}>{n ? t("site.translations.missing", { n }) : t("site.translations.complete")}</span>
            </button>
          );
        })}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {FIELDS.map(([f, max]) => (originals[f] ? row(`tr-${f}`, t(`site.translations.${f}`), originals[f], v[f], max, (s) => patch({ [f]: s })) : null))}
        {originals.highlights.map((h, i) => {
          const set = (p: { title?: string; text?: string }) => patch({ highlights: v.highlights.map((x, k) => (k === i ? { ...x, ...p } : x)) });
          return (
            <div key={h.title} className="grid content-start gap-3 rounded-xl border p-4">
              {row(`tr-h${i}`, t("site.translations.highlight", { n: i + 1 }), h.title, v.highlights[i].title, 40, (s) => set({ title: s }))}
              {h.text ? row(`tr-ht${i}`, t("site.translations.highlightText"), h.text, v.highlights[i].text, 160, (s) => set({ text: s })) : null}
            </div>
          );
        })}
      </div>
      <div>
        <Button type="button" disabled={pending} onClick={() => call(() => saveTranslationAction({ locale: tab, texts: v }), { success: t("common.saved"), onSuccess: () => router.refresh() })}>
          {t("common.save")}
        </Button>
      </div>
    </div>
  );
}
