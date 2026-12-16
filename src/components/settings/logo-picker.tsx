"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ImageIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCall } from "@/components/forms/use-call";
import { updateGymLogoAction } from "@/server/actions/site";

/** ~300 KB once decoded (server limit), as a base64 data URL. */
const MAX_URL = 400_000;

/** Loads any browser-readable image (SVG included, which createImageBitmap rejects). */
function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const src = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      URL.revokeObjectURL(src);
      reject(new Error("decode"));
    };
    img.src = src;
  });
}

/**
 * Fits a logo inside a square box (aspect ratio kept, transparency kept) and
 * re-encodes it in the browser: WebP first, PNG where WebP encoding is missing.
 */
async function toLogo(file: File): Promise<string> {
  const bitmap = await loadImage(file);
  // SVGs without intrinsic size report 0×0: draw them on a 512 box.
  const bw = bitmap.naturalWidth || 512;
  const bh = bitmap.naturalHeight || 512;
  try {
    for (const box of [512, 384, 256]) {
      const scale = file.type === "image/svg+xml" ? box / Math.max(bw, bh) : Math.min(1, box / Math.max(bw, bh));
      const w = Math.max(1, Math.round(bw * scale));
      const h = Math.max(1, Math.round(bh * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, w, h);
      const webp = canvas.toDataURL("image/webp", 0.9);
      const url = webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
      if (url.length < MAX_URL) return url;
    }
  } finally {
    URL.revokeObjectURL(bitmap.src);
  }
  throw new Error("too_large");
}

export function LogoPicker({ initialUrl, name }: { initialUrl: string | null; name: string }) {
  const t = useTranslations();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(initialUrl);
  const { call, pending } = useCall();

  async function pick(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error(t("errors.photo_invalid"));
    let url: string;
    try {
      url = await toLogo(file);
    } catch {
      return toast.error(t("errors.photo_invalid"));
    }
    call(() => updateGymLogoAction({ logo: url }), {
      success: t("common.saved"),
      onSuccess: () => {
        setPreview(url);
        router.refresh();
      },
    });
  }

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

  return (
    <div className="flex flex-wrap items-center gap-4">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={pending}
        aria-label={preview ? t("settings.logoChange") : t("settings.logoAdd")}
        className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-dashed bg-[repeating-conic-gradient(var(--muted)_0_25%,transparent_0_50%)] bg-[length:16px_16px] p-2 text-muted-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-60"
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="grid justify-items-center gap-1 text-xs font-semibold">
            <ImageIcon className="size-6" />
            {initials}
          </span>
        )}
      </button>
      <div className="grid gap-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => input.current?.click()}>
            <UploadIcon />
            {preview ? t("settings.logoChange") : t("settings.logoAdd")}
          </Button>
          {preview ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() =>
                call(() => updateGymLogoAction({ logo: null }), {
                  success: t("common.saved"),
                  onSuccess: () => {
                    setPreview(null);
                    router.refresh();
                  },
                })
              }
            >
              <Trash2Icon />
              {t("common.remove")}
            </Button>
          ) : null}
        </div>
        <p className="max-w-sm text-xs text-muted-foreground">{t("settings.logoHint")}</p>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/webp,image/jpeg,image/svg+xml"
        className="hidden"
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
