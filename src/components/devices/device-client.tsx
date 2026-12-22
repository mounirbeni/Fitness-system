"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CopyIcon, KeyRoundIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { DEVICE_KINDS, type DeviceKind } from "@/db/schema/app";
import { addDeviceAction, removeDeviceAction, rotateDeviceAction } from "@/server/actions/devices";

/** Shown once: only a hash of the key is stored. */
function Secret({ url }: { url: string }) {
  const t = useTranslations();
  return (
    <div className="grid gap-2">
      <div className="flex gap-2">
        <Input readOnly dir="ltr" value={url} aria-label={t("devices.secretTitle")} className="h-9 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <Button
          variant="outline"
          size="icon"
          className="size-9"
          aria-label={t("common.copy")}
          onClick={() => navigator.clipboard.writeText(url).then(() => toast.success(t("common.copied")))}
        >
          <CopyIcon />
        </Button>
      </div>
      <p className="text-sm font-medium text-amber-700">{t("devices.secretNote")}</p>
    </div>
  );
}

export function AddDeviceDialog() {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<DeviceKind>("zkteco");
  const [url, setUrl] = useState<string | null>(null);
  const { formProps, pending, fieldErrors } = useFormAction(addDeviceAction, {
    successMessage: t("devices.added"),
    onSuccess: (d) => (d?.url ? setUrl(d.url) : setOpen(false)),
  });
  return (
    <>
      <Button
        className="h-9"
        onClick={() => {
          setUrl(null);
          setOpen(true);
        }}
      >
        <PlusIcon />
        {t("devices.add")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{url ? t("devices.secretTitle") : t("devices.add")}</DialogTitle>
            <DialogDescription>{t("devices.addDesc")}</DialogDescription>
          </DialogHeader>
          {url ? (
            <Secret url={url} />
          ) : (
            <form {...formProps} className="grid gap-4">
              <Field label={t("devices.name")} name="name" required maxLength={60} placeholder={t("devices.namePh")} error={fieldErrors.name} />
              <Field label={t("devices.kind")} name="kind" error={fieldErrors.kind}>
                <NativeSelect id="f-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value as DeviceKind)}>
                  {DEVICE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(`devices.kinds.${k}`)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              {kind === "zkteco" ? (
                <Field label={t("devices.serial")} name="serial" required dir="ltr" autoComplete="off" hint={t("devices.serialHint")} error={fieldErrors.serial} />
              ) : null}
              <DialogFooter>
                <SubmitButton pending={pending}>{t("common.save")}</SubmitButton>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function RotateDeviceButton({ id }: { id: string }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  return (
    <>
      <Button
        variant="outline"
        className="h-9"
        onClick={() => {
          setUrl(null);
          setOpen(true);
        }}
      >
        <KeyRoundIcon />
        {t("devices.rotate")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{url ? t("devices.secretTitle") : t("devices.rotate")}</DialogTitle>
            <DialogDescription>{t("devices.rotateDesc")}</DialogDescription>
          </DialogHeader>
          {url ? (
            <Secret url={url} />
          ) : (
            <DialogFooter>
              <Button disabled={pending} onClick={() => call(() => rotateDeviceAction({ id }), { onSuccess: (d) => d && setUrl(d.url) })}>
                {t("devices.rotate")}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function RemoveDeviceButton({ id, name }: { id: string; name: string }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="icon" className="size-9" onClick={() => setOpen(true)} aria-label={`${t("devices.remove")} — ${name}`} title={t("devices.remove")}>
        <Trash2Icon />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("devices.removeTitle", { name })}</DialogTitle>
            <DialogDescription>{t("devices.removeDesc")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => call(() => removeDeviceAction({ id }), { success: t("devices.removed"), onSuccess: () => setOpen(false) })}
            >
              {t("devices.remove")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
