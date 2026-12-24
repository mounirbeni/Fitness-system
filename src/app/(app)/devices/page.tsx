import { asc, count, eq, sql } from "drizzle-orm";
import { getFormatter, getTranslations } from "next-intl/server";
import { ScanFaceIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { AddDeviceDialog, DeviceAccessButton, RemoveDeviceButton, RotateDeviceButton } from "@/components/devices/device-client";
import { DeviceFinder } from "@/components/devices/device-finder";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/db";
import { accessDevice, client, deviceAccess } from "@/db/schema/app";
import { appUrl } from "@/lib/auth";
import { requirePagePermission } from "@/lib/context";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.devices") };
}

const code = (text: string) => (
  <code dir="ltr" className="inline-block max-w-full rounded bg-muted px-1.5 py-0.5 font-mono text-xs break-all">
    {text}
  </code>
);

export default async function DevicesPage() {
  const ctx = await requirePagePermission("settings.manage");
  const t = await getTranslations();
  const f = await getFormatter();
  const [devices, [{ members }], told] = await Promise.all([
    db
      .select({
        id: accessDevice.id,
        name: accessDevice.name,
        kind: accessDevice.kind,
        serial: accessDevice.serial,
        lastSeenAt: accessDevice.lastSeenAt,
        accessSync: accessDevice.accessSync,
        dateFormat: accessDevice.dateFormat,
        protocol: accessDevice.protocol,
      })
      .from(accessDevice)
      .where(eq(accessDevice.gymId, ctx.gym.id))
      .orderBy(asc(accessDevice.createdAt)),
    db.select({ members: count() }).from(client).where(eq(client.gymId, ctx.gym.id)),
    db
      .select({
        deviceId: deviceAccess.deviceId,
        done: sql<number>`count(*) FILTER (WHERE ${deviceAccess.applied} = ${deviceAccess.sent})`.mapWith(Number),
        restricted: sql<number>`count(*) FILTER (WHERE ${deviceAccess.applied} IS DISTINCT FROM 'open')`.mapWith(Number),
        refused: count(deviceAccess.returnCode),
        code: sql<number | null>`min(${deviceAccess.returnCode})`,
      })
      .from(deviceAccess)
      .where(eq(deviceAccess.gymId, ctx.gym.id))
      .groupBy(deviceAccess.deviceId),
  ]);
  /** What the terminal has confirmed, never what was merely sent. */
  const accessStatus = (d: (typeof devices)[number]) => {
    const s = told.find((x) => x.deviceId === d.id);
    if (!d.accessSync) return s?.restricted ? t("devices.access.releasing", { left: s.restricted }) : null;
    if (!d.protocol) return t("devices.access.waiting");
    if (s?.refused) return t("devices.access.refused", { n: s.refused, code: String(s.code) });
    return t("devices.access.progress", { done: s?.done ?? 0, total: members });
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.devices")} description={t("devices.subtitle")} actions={ctx.writable ? <AddDeviceDialog /> : null} />
      <Card>
        <CardContent>
          {devices.length === 0 ? (
            <div className="space-y-2 py-10 text-center text-sm text-muted-foreground">
              <ScanFaceIcon className="mx-auto size-9 opacity-60" />
              <p>{t("devices.empty")}</p>
            </div>
          ) : (
            <ul className="divide-y">
              {devices.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1 basis-48 text-sm">
                    <p className="font-medium break-words">{d.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {t(`devices.kinds.${d.kind}`)}
                      {d.serial ? <> · <bdi dir="ltr">{d.serial}</bdi></> : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {d.lastSeenAt ? t("devices.lastSeen", { when: f.dateTime(d.lastSeenAt, { dateStyle: "medium", timeStyle: "short", timeZone: ctx.gym.timezone }) }) : t("devices.never")}
                    </p>
                    {accessStatus(d) ? <p className="text-xs font-medium">{accessStatus(d)}</p> : null}
                  </div>
                  {ctx.writable ? (
                    <div className="flex items-center gap-1.5">
                      {d.kind === "zkteco" ? <DeviceAccessButton id={d.id} name={d.name} on={d.accessSync} dateFormat={d.dateFormat} /> : <RotateDeviceButton id={d.id} kiosk={d.kind === "kiosk"} />}
                      <RemoveDeviceButton id={d.id} name={d.name} />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("devices.finder.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <DeviceFinder />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("devices.howTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <p>{t("devices.howKiosk")}</p>
          <ol className="list-decimal space-y-2 ps-5">
            <li>{t("devices.how1")}</li>
            <li>{t.rich("devices.howZk", { host: () => code(new URL(appUrl).hostname) })}</li>
            <li className="space-y-1">
              <p>{t("devices.bridge")}</p>
              <p>{t("devices.bridgeHow")}</p>
              <p>{t("devices.bridgeFirewall")}</p>
              <a href="/mbnfit-bridge.exe" download className="inline-block py-1 font-medium text-primary underline underline-offset-4">
                {t("devices.bridgeGet")}
              </a>
            </li>
            <li>{t("devices.howHik")}</li>
            <li>{t("devices.howDahua")}</li>
            <li>{t("devices.howAnviz")}</li>
            <li>{t("devices.howAkuvox")}</li>
            <li>{t.rich("devices.howOther", { example: () => code('{"member": 12, "method": "face"}') })}</li>
            <li>{t.rich("devices.howGate", { param: () => code("?gate=1") })}</li>
          </ol>
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">{t("devices.limit")}</p>
          <p className="text-muted-foreground">{t("devices.privacy")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
