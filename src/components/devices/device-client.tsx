"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CopyIcon, ExternalLinkIcon, DoorOpenIcon, KeyRoundIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { DEVICE_KINDS, ZK_DATE_FORMATS, type DeviceKind, type ZkDateFormat } from "@/db/schema/app";
import { addDeviceAction, removeDeviceAction, rotateDeviceAction, setDeviceAccessAction } from "@/server/actions/devices";

/** Shown once: only a hash of the key is stored. */
function Secret({ url, kiosk }: { url: string; kiosk: boolean }) {
  const t = useTranslations();
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    if (!kiosk) return;
    let live = true;
    import("qrcode").then(({ default: QRCode }) => QRCode.toDataURL(url, { margin: 1, width: 440 })).then((d) => live && setQr(d)).catch(() => {});
    return () => {
      live = false;
    };
  }, [kiosk, url]);
  return (
    <div className="grid gap-2">
      {kiosk ? (
        <>
          <p className="text-sm">{t("devices.kioskOpenHint")}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr ? <img src={qr} alt={t("devices.secretTitle")} className="mx-auto size-52 rounded-lg border" /> : <div className="mx-auto size-52 rounded-lg border" />}
          <a href={url} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
            <ExternalLinkIcon />
            {t("devices.kioskOpen")}
          </a>
        </>
      ) : null}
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
  const [kind, setKind] = useState<DeviceKind>("kiosk");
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
            <Secret url={url} kiosk={kind === "kiosk"} />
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

/** ZKTeco: whether the terminal refuses members without a valid membership. */
export function DeviceAccessButton({ id, name, on, dateFormat }: { id: string; name: string; on: boolean; dateFormat: ZkDateFormat | null }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const { formProps, pending, fieldErrors } = useFormAction(setDeviceAccessAction, {
    successMessage: t("devices.access.saved"),
    onSuccess: () => setOpen(false),
  });
  return (
    <>
      <Button variant="outline" className="h-9" onClick={() => setOpen(true)} aria-label={`${t("devices.access.title")} — ${name}`}>
        <DoorOpenIcon />
        {t("devices.access.title")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("devices.access.title")}</DialogTitle>
            <DialogDescription>{t("devices.access.desc")}</DialogDescription>
          </DialogHeader>
          <form {...formProps} className="grid gap-4">
            <input type="hidden" name="id" value={id} />
            <ul className="list-disc space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3 ps-7 text-sm text-amber-900">
              <li>{t("devices.access.warnAdmin")}</li>
              <li>{t("devices.access.warnName")}</li>
              <li>{t("devices.access.warnTest")}</li>
              <li>{t("devices.access.warnHours")}</li>
            </ul>
            <Field label={t("devices.access.who")} name="on" error={fieldErrors.on}>
              <NativeSelect id="f-on" name="on" defaultValue={on ? "1" : "0"}>
                <option value="0">{t("devices.access.off")}</option>
                <option value="1">{t("devices.access.on")}</option>
              </NativeSelect>
            </Field>
            <Field label={t("devices.access.format")} name="dateFormat" hint={t("devices.access.formatHint")} error={fieldErrors.dateFormat}>
              <NativeSelect id="f-dateFormat" name="dateFormat" defaultValue={dateFormat ?? "auto"}>
                {(["auto", ...ZK_DATE_FORMATS] as const).map((f) => (
                  <option key={f} value={f}>
                    {t(`devices.access.formats.${f}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <DialogFooter>
              <SubmitButton pending={pending}>{t("common.save")}</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function RotateDeviceButton({ id, kiosk }: { id: string; kiosk: boolean }) {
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
            <Secret url={url} kiosk={kiosk} />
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
