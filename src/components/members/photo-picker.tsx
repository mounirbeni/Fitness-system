"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CameraIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const SIZE = 360;

/** Center-crops and downsizes an image to a small square WebP/JPEG data URL. */
async function toSquareDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  const webp = canvas.toDataURL("image/webp", 0.82);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.85);
}

export function PhotoPicker({
  name = "photo",
  initialUrl,
  onChange,
  className,
}: {
  name?: string;
  initialUrl?: string | null;
  onChange?: (dataUrl: string | null) => void;
  className?: string;
}) {
  const t = useTranslations();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState<string | null>(null);
  const preview = value ?? initialUrl ?? null;

  async function pick(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error(t("errors.photo_invalid"));
    try {
      const url = await toSquareDataUrl(file);
      setValue(url);
      onChange?.(url);
    } catch {
      toast.error(t("errors.photo_invalid"));
    }
  }

  return (
    <div className={cn("flex items-center gap-4", className)}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="group relative grid size-24 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-dashed bg-muted/50 text-muted-foreground transition-colors hover:border-primary hover:text-primary"
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="size-full object-cover" />
        ) : (
          <CameraIcon className="size-7" />
        )}
      </button>
      <div className="space-y-1.5 text-sm">
        <p className="font-medium">{t("members.photo")}</p>
        <p className="text-xs text-muted-foreground">{t("members.photoHint")}</p>
        <div className="flex gap-3">
          <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => input.current?.click()}>
            {preview ? t("members.changePhoto") : t("members.addPhoto")}
          </button>
          {value ? (
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => {
                setValue(null);
                onChange?.(null);
              }}
            >
              <XIcon className="size-3" />
              {t("common.remove")}
            </button>
          ) : null}
        </div>
      </div>
      <input ref={input} type="file" accept="image/*" capture="user" hidden onChange={(e) => pick(e.target.files?.[0])} />
      {value ? <input type="hidden" name={name} value={value} /> : null}
    </div>
  );
}
