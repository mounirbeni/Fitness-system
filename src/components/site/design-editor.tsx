"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, EyeIcon, EyeOffIcon, Loader2Icon, MonitorIcon, PlusIcon, SmartphoneIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCall } from "@/components/forms/use-call";
import { HEX_RE } from "@/lib/color";
import { BRAND_PALETTES, brandCss, brandMode, type Brand } from "@/lib/gym-colors";
import {
  HERO_BACKDROPS,
  HERO_LAYOUTS,
  SITE_CORNERS,
  SITE_FONTS,
  SITE_SECTIONS,
  type SiteDesign,
  type SiteSection,
} from "@/lib/site-design-options";
import { siteFont } from "@/lib/site-fonts";
import { cn } from "@/lib/utils";
import { saveDesignAction } from "@/server/actions/site";

type Mode = 1 | 2 | 3;

/** UTF-8 JSON -> base64url (for the preview URL). */
function encode(v: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(v));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function Choice({ selected, onClick, children, className }: { selected: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "relative rounded-xl border bg-card p-2 text-start text-xs font-medium transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        selected ? "border-foreground/40 shadow-sm ring-1 ring-foreground/20" : "hover:border-foreground/25",
        className,
      )}
    >
      {children}
      {selected ? (
        <span className="absolute top-1.5 end-1.5 grid size-4 place-items-center rounded-full bg-foreground text-background">
          <CheckIcon className="size-2.5" />
        </span>
      ) : null}
    </button>
  );
}

function ColorField({ label, hint, value, onChange }: { label: string; hint?: string; value: string; onChange: (v: string) => void }) {
  // While typing, show the draft; otherwise the current value (also after picking with the swatch).
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? value;
  return (
    <div className="grid gap-1.5">
      <Label className="text-xs">{label}</Label>
      <div className="flex items-center gap-2">
        <label className="relative size-9 shrink-0 cursor-pointer overflow-hidden rounded-lg border shadow-xs" style={{ background: value }}>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value.toLowerCase())} className="absolute inset-0 cursor-pointer opacity-0" aria-label={label} />
        </label>
        <Input
          value={text}
          maxLength={7}
          dir="ltr"
          className="h-9 font-mono text-xs uppercase"
          onChange={(e) => {
            const v = e.target.value.trim().toLowerCase();
            setDraft(v);
            const h = v.startsWith("#") ? v : `#${v}`;
            if (HEX_RE.test(h)) onChange(h);
          }}
          onBlur={() => setDraft(null)}
        />
      </div>
      {hint ? <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Tiny schematic of each hero layout. */
function HeroSketch({ id }: { id: (typeof HERO_LAYOUTS)[number] }) {
  const bar = "rounded-full bg-white/70";
  if (id === "light")
    return (
      <span className="flex h-14 flex-col justify-center gap-1 rounded-lg border bg-background p-2">
        <span className="h-2 w-2/3 rounded-full bg-foreground/70" />
        <span className="h-1 w-8 rounded-full bg-primary" />
        <span className="h-1 w-1/2 rounded-full bg-muted-foreground/40" />
      </span>
    );
  if (id === "split")
    return (
      <span className="flex h-14 items-center gap-1.5 rounded-lg bg-sidebar p-2">
        <span className="flex flex-1 flex-col gap-1">
          <span className={cn("h-2 w-full", bar)} />
          <span className="h-1.5 w-1/2 rounded-full bg-primary" />
        </span>
        <span className="h-full w-2/5 rounded-md bg-gradient-to-br from-primary to-[var(--brand-2,var(--primary))]" />
      </span>
    );
  return (
    <span className="flex h-14 flex-col justify-end gap-1 overflow-hidden rounded-lg bg-sidebar p-2 [background-image:radial-gradient(circle_at_85%_0%,var(--primary),transparent_60%)]">
      <span className={cn("h-2.5 w-3/4", bar)} />
      <span className="h-1.5 w-1/3 rounded-full bg-primary" />
    </span>
  );
}

export function DesignEditor({ slug, initialBrand, initialDesign }: { slug: string; initialBrand: Brand; initialDesign: SiteDesign }) {
  const t = useTranslations();
  const router = useRouter();
  const { call, pending } = useCall();

  // Colours: keep all three values so switching modes never loses a choice.
  const [mode, setMode] = useState<Mode>(brandMode(initialBrand));
  const [primary, setPrimary] = useState(initialBrand.primary);
  const [secondary, setSecondary] = useState(initialBrand.secondary ?? "#f59e0b");
  const [base, setBase] = useState(initialBrand.base ?? "#141414");
  const [design, setDesign] = useState<SiteDesign>(initialDesign);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");

  const brand: Brand = useMemo(
    () => ({ primary, secondary: mode >= 2 ? secondary : null, base: mode === 3 ? base : null }),
    [primary, secondary, base, mode],
  );
  const cleanDesign: SiteDesign = useMemo(
    () => ({ ...design, cta: design.cta?.trim() || null, highlights: design.highlights.filter((h) => h.title.trim()).map((h) => ({ title: h.title.trim(), text: h.text.trim() })) }),
    [design],
  );
  const set = <K extends keyof SiteDesign>(k: K, v: SiteDesign[K]) => setDesign((d) => ({ ...d, [k]: v }));

  // Live recolour of the app itself while choosing (dropped when leaving without saving).
  useEffect(() => {
    const el = document.createElement("style");
    el.dataset.brandPreview = "1";
    el.textContent = brandCss(brand);
    document.body.appendChild(el);
    return () => el.remove();
  }, [brand]);

  // Live preview of the landing page (debounced).
  const [src, setSrc] = useState(() => `/g/${slug}?preview=1&embed=1&d=${encode({ brand, design: cleanDesign })}`);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => {
      setLoading(true);
      setSrc(`/g/${slug}?preview=1&embed=1&d=${encode({ brand, design: cleanDesign })}`);
    }, 450);
    return () => clearTimeout(id);
  }, [brand, cleanDesign, slug]);

  // Scale the framed page to the panel width.
  const box = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(560);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setBoxW(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const frameW = device === "desktop" ? 1280 : 390;
  const scale = Math.min(1, boxW / frameW);
  const frameH = device === "desktop" ? 1500 : 1100;

  const visible = design.sections;
  const hidden = SITE_SECTIONS.filter((s) => !visible.includes(s));
  const move = (i: number, dir: -1 | 1) => {
    const next = [...visible];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    set("sections", next);
  };

  const save = () =>
    call(() => saveDesignAction({ brand, design: cleanDesign }), {
      success: t("design.saved"),
      onSuccess: () => router.refresh(),
    });

  const heading = (title: string, desc?: string) => (
    <div className="space-y-0.5">
      <p className="text-sm font-semibold">{title}</p>
      {desc ? <p className="text-xs text-muted-foreground">{desc}</p> : null}
    </div>
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="space-y-7">
        {/* Colours */}
        <section className="space-y-3">
          {heading(t("design.colors"), t("design.colorsDesc"))}
          <div className="inline-flex rounded-lg border bg-muted/50 p-0.5">
            {([1, 2, 3] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn("rounded-md px-3 py-1.5 text-xs font-medium transition-colors", mode === m ? "bg-background shadow-xs" : "text-muted-foreground hover:text-foreground")}
              >
                {t("design.modeN", { n: m })}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <ColorField label={t("design.primary")} hint={t("design.primaryHint")} value={primary} onChange={setPrimary} />
            {mode >= 2 ? <ColorField label={t("design.secondary")} hint={t("design.secondaryHint")} value={secondary} onChange={setSecondary} /> : null}
            {mode === 3 ? <ColorField label={t("design.base")} hint={t("design.baseHint")} value={base} onChange={setBase} /> : null}
          </div>
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">{t("design.palettes")}</p>
            <div className="flex flex-wrap gap-1.5">
              {BRAND_PALETTES.map((p) => {
                const on = p.brand.primary === brand.primary && p.brand.secondary === brand.secondary && p.brand.base === brand.base;
                return (
                  <button
                    key={p.id}
                    type="button"
                    title={t(`design.palette.${p.id}`)}
                    onClick={() => {
                      setPrimary(p.brand.primary);
                      if (p.brand.secondary) setSecondary(p.brand.secondary);
                      if (p.brand.base) setBase(p.brand.base);
                      setMode(brandMode(p.brand));
                    }}
                    className={cn("flex items-center gap-1.5 rounded-full border bg-card py-1 pe-2.5 ps-1 text-xs", on ? "ring-2 ring-foreground/30" : "hover:border-foreground/25")}
                  >
                    <span className="flex -space-x-1.5">
                      {[p.brand.primary, p.brand.secondary, p.brand.base].filter(Boolean).map((c, i) => (
                        <span key={i} className="size-4 rounded-full border border-background" style={{ background: c! }} />
                      ))}
                    </span>
                    {t(`design.palette.${p.id}`)}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Hero */}
        <section className="space-y-3 border-t pt-6">
          {heading(t("design.hero"), t("design.heroDesc"))}
          <div className="grid grid-cols-3 gap-2">
            {HERO_LAYOUTS.map((h) => (
              <Choice key={h} selected={design.hero === h} onClick={() => set("hero", h)}>
                <HeroSketch id={h} />
                <span className="mt-1.5 block">{t(`design.heroes.${h}`)}</span>
              </Choice>
            ))}
          </div>
          {design.hero !== "light" ? (
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">{t("design.backdrop")}</p>
              <div className="flex flex-wrap gap-1.5">
                {HERO_BACKDROPS.map((b) => (
                  <Choice key={b} selected={design.backdrop === b} onClick={() => set("backdrop", b)} className="px-3 py-1.5 pe-7">
                    {t(`design.backdrops.${b}`)}
                  </Choice>
                ))}
              </div>
            </div>
          ) : null}
        </section>

        {/* Typography & shapes */}
        <section className="grid gap-5 border-t pt-6 sm:grid-cols-2">
          <div className="space-y-3">
            {heading(t("design.font"))}
            <div className="grid grid-cols-3 gap-2">
              {SITE_FONTS.map((f) => {
                const sf = siteFont(f);
                return (
                  <Choice key={f} selected={design.font === f} onClick={() => set("font", f)}>
                    <span className={cn("block text-center", sf.className)} style={sf.style}>
                      <span className={cn("block font-display text-2xl leading-8 font-extrabold", f === "elegant" ? "" : "uppercase")}>Aa</span>
                    </span>
                    <span className="mt-1 block text-center">{t(`design.fonts.${f}`)}</span>
                  </Choice>
                );
              })}
            </div>
          </div>
          <div className="space-y-3">
            {heading(t("design.corners"))}
            <div className="grid grid-cols-3 gap-2">
              {SITE_CORNERS.map((c) => (
                <Choice key={c} selected={design.corners === c} onClick={() => set("corners", c)}>
                  <span className="grid h-8 place-items-center">
                    <span className={cn("h-5 w-10 bg-primary", { sharp: "rounded-[3px]", soft: "rounded-md", round: "rounded-full" }[c])} />
                  </span>
                  <span className="mt-1 block text-center">{t(`design.cornerStyles.${c}`)}</span>
                </Choice>
              ))}
            </div>
          </div>
        </section>

        {/* Main button */}
        <section className="space-y-2 border-t pt-6">
          <Label htmlFor="d-cta" className="text-sm font-semibold">
            {t("design.cta")}
          </Label>
          <Input id="d-cta" value={design.cta ?? ""} maxLength={32} placeholder={t("site.public.ctaPlans")} onChange={(e) => set("cta", e.target.value)} />
          <p className="text-xs text-muted-foreground">{t("design.ctaHint")}</p>
        </section>

        {/* Sections */}
        <section className="space-y-3 border-t pt-6">
          {heading(t("design.sections"), t("design.sectionsDesc"))}
          <ul className="divide-y rounded-xl border">
            {visible.map((s, i) => (
              <li key={s} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="w-5 text-xs text-muted-foreground tabular">{i + 1}</span>
                <span className="flex-1 font-medium">{t(`design.sectionNames.${s}`)}</span>
                {s === "highlights" && design.highlights.every((h) => !h.title.trim()) ? <span className="text-[11px] text-muted-foreground">{t("design.emptyHidden")}</span> : null}
                <Button type="button" size="icon-xs" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("design.up")}>
                  <ArrowUpIcon />
                </Button>
                <Button type="button" size="icon-xs" variant="ghost" disabled={i === visible.length - 1} onClick={() => move(i, 1)} aria-label={t("design.down")}>
                  <ArrowDownIcon />
                </Button>
                <Button type="button" size="icon-xs" variant="ghost" onClick={() => set("sections", visible.filter((x) => x !== s))} aria-label={t("design.hide")}>
                  <EyeOffIcon />
                </Button>
              </li>
            ))}
            {hidden.map((s: SiteSection) => (
              <li key={s} className="flex items-center gap-2 bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                <span className="w-5" />
                <span className="flex-1 line-through decoration-muted-foreground/40">{t(`design.sectionNames.${s}`)}</span>
                <Button type="button" size="xs" variant="outline" onClick={() => set("sections", [...visible, s])}>
                  <EyeIcon />
                  {t("design.show")}
                </Button>
              </li>
            ))}
          </ul>
        </section>

        {/* Highlights */}
        <section className="space-y-3 border-t pt-6">
          {heading(t("design.highlights"), t("design.highlightsDesc"))}
          {design.highlights.map((h, i) => (
            <div key={i} className="grid gap-2 rounded-xl border p-3">
              <div className="flex items-center gap-2">
                <span className="font-display text-lg font-extrabold text-primary tabular">{String(i + 1).padStart(2, "0")}</span>
                <Input
                  value={h.title}
                  maxLength={40}
                  placeholder={t("design.highlightTitlePh")}
                  onChange={(e) => set("highlights", design.highlights.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))}
                />
                <Button type="button" size="icon-sm" variant="ghost" onClick={() => set("highlights", design.highlights.filter((_, k) => k !== i))} aria-label={t("common.remove")}>
                  <Trash2Icon />
                </Button>
              </div>
              <Textarea
                value={h.text}
                maxLength={160}
                rows={2}
                placeholder={t("design.highlightTextPh")}
                onChange={(e) => set("highlights", design.highlights.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)))}
              />
            </div>
          ))}
          {design.highlights.length < 4 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                set("highlights", [...design.highlights, { title: "", text: "" }]);
                if (!visible.includes("highlights")) set("sections", [...visible, "highlights"]);
              }}
            >
              <PlusIcon />
              {t("design.addHighlight")}
            </Button>
          ) : null}
        </section>

        <div className="sticky bottom-0 -mx-1 flex items-center gap-3 border-t bg-card/95 px-1 py-3 backdrop-blur">
          <Button type="button" onClick={save} disabled={pending}>
            {pending ? <Loader2Icon className="animate-spin" /> : null}
            {t("design.save")}
          </Button>
          <p className="text-xs text-muted-foreground">{t("design.saveHint")}</p>
        </div>
      </div>

      {/* Live preview */}
      <div className="xl:sticky xl:top-20 xl:self-start">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-semibold">
            {t("design.preview")}
            {loading ? <Loader2Icon className="size-3.5 animate-spin text-muted-foreground" /> : null}
          </p>
          <div className="inline-flex rounded-lg border bg-muted/50 p-0.5">
            {(["desktop", "mobile"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDevice(d)}
                aria-label={t(`design.${d}`)}
                className={cn("rounded-md px-2 py-1", device === d ? "bg-background shadow-xs" : "text-muted-foreground")}
              >
                {d === "desktop" ? <MonitorIcon className="size-4" /> : <SmartphoneIcon className="size-4" />}
              </button>
            ))}
          </div>
        </div>
        <div ref={box} className="overflow-hidden rounded-xl border bg-muted/40 shadow-sm">
          <div className="mx-auto overflow-hidden" style={{ width: frameW * scale, height: Math.min(frameH * scale, 760) }}>
            <iframe
              key={device}
              title={t("design.preview")}
              src={src}
              onLoad={() => setLoading(false)}
              style={{ width: frameW, height: Math.min(frameH, 760 / scale), transform: `scale(${scale})`, transformOrigin: "0 0" }}
              className="border-0 bg-background"
            />
          </div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{t("design.previewHint")}</p>
      </div>
    </div>
  );
}
