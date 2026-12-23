"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ImagePlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { Field, NativeSelect } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { MACHINES, MAX_GYM_PHOTOS, PHOTO_ZONES, type PhotoZone } from "@/lib/gym-photos";
import { addGymPhotoAction, deleteGymPhotoAction } from "@/server/actions/site";

/** ~600 KB once decoded (server limit), as a base64 data URL. */
const MAX_URL = 800_000;

/** Turns a phone picture upright, fits it in 1600 px and compresses it until it is light enough. */
async function toPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    for (const [box, quality] of [[1600, 0.85], [1400, 0.8], [1200, 0.75], [900, 0.7]]) {
      const scale = Math.min(1, box / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const webp = canvas.toDataURL("image/webp", quality);
      const url = webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", quality);
      if (url.length < MAX_URL) return url;
    }
  } finally {
    bitmap.close();
  }
  throw new Error("too_large");
}

export function PhotoManager({ photos }: { photos: { id: string; zone: PhotoZone; label: string | null; model: string | null; rare: boolean; src: string | null }[] }) {
  const t = useTranslations();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [zone, setZone] = useState<PhotoZone>("cardio");
  const [label, setLabel] = useState("");
  const [model, setModel] = useState("");
  const [rare, setRare] = useState(false);
  const { call, pending, busyKey } = useCall();

  async function add(file?: File) {
    if (!file) return;
    let photo: string;
    try {
      photo = await toPhoto(file);
    } catch {
      toast.error(t("errors.photo_invalid"));
      return;
    }
    call(() => addGymPhotoAction({ zone, label: label || undefined, model, rare, photo }), {
      success: t("common.saved"),
      key: "add",
      onSuccess: () => {
        setLabel("");
        setModel("");
        setRare(false);
        router.refresh();
      },
    });
  }

  return (
    <div className="grid gap-6">
      <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
        <Field label={t("site.photos.zone")} name="photoZone">
          <NativeSelect id="f-photoZone" value={zone} onChange={(e) => {
              setZone(e.target.value as PhotoZone);
              setLabel("");
            }}>
            {PHOTO_ZONES.map((z) => (
              <option key={z} value={z}>
                {t(`site.photos.zones.${z}`)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t("site.photos.label")} name="photoLabel">
          <NativeSelect id="f-photoLabel" value={label} disabled={!MACHINES[zone]} onChange={(e) => setLabel(e.target.value)}>
            <option value="">{t("site.photos.noLabel")}</option>
            {MACHINES[zone]?.map((m) => (
              <option key={m} value={m}>
                {t(`site.photos.machines.${m}`)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <div className="grid gap-1.5">
          <Label htmlFor="f-photoModel">{t("site.photos.model")}</Label>
          <Input id="f-photoModel" value={model} onChange={(e) => setModel(e.target.value)} maxLength={60} dir="ltr" placeholder="Technogym Skillrun" />
        </div>
        <Button type="button" disabled={pending || photos.length >= MAX_GYM_PHOTOS} onClick={() => input.current?.click()}>
          <ImagePlusIcon />
          {t("site.photos.add")}
        </Button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void add(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      <label className="flex items-start gap-3 rounded-xl border p-4">
        <Switch checked={rare} onCheckedChange={setRare} id="f-photoRare" />
        <span className="grid gap-0.5">
          <span className="cursor-pointer text-sm font-medium">{t("site.photos.rare")}</span>
          <span className="text-xs text-muted-foreground">{t("site.photos.rareHint")}</span>
        </span>
      </label>
      {photos.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {photos.map((p) => (
            <li key={p.id} className="overflow-hidden rounded-xl border">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src ?? `/api/gym/photo/${p.id}`} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
              <div className="flex items-center justify-between gap-2 p-2 text-xs">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.label ? t(`site.photos.machines.${p.label}`) : t(`site.photos.zones.${p.zone}`)}</span>
                  {p.model ? <bdi className="block truncate">{p.model}</bdi> : null}
                  {p.rare ? <span className="block truncate font-medium text-primary">{t("site.photos.rareBadge")}</span> : null}
                  {p.label ? <span className="block truncate text-muted-foreground">{t(`site.photos.zones.${p.zone}`)}</span> : null}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t("common.remove")}
                  disabled={pending && busyKey === p.id}
                  onClick={() => {
                    if (!window.confirm(t("site.photos.confirmRemove"))) return;
                    call(() => deleteGymPhotoAction({ id: p.id }), { success: t("common.saved"), key: p.id, onSuccess: () => router.refresh() });
                  }}
                >
                  <Trash2Icon />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t("site.photos.empty")}</p>
      )}
    </div>
  );
}
