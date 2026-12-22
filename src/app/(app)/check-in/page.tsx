import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { CheckCircle2Icon, TabletSmartphoneIcon, XCircleIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { MemberAvatar } from "@/components/app/member-avatar";
import { LiveRefresh } from "@/components/checkin/live-refresh";
import { CheckInStation } from "@/components/checkin/check-in-station";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getGymContext } from "@/lib/context";
import { listTodayAttendance } from "@/server/queries";
import { hasDevices } from "@/server/devices";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.checkin") };
}

export default async function CheckInPage() {
  const ctx = await getGymContext();
  const t = await getTranslations();
  const f = await getFormatter();
  const [log, live] = await Promise.all([listTodayAttendance(ctx), hasDevices(ctx.gym.id)]);
  const granted = log.filter((l) => l.granted).length;
  return (
    <div className="space-y-6">
      <PageHeader
        title={t("nav.checkin")}
        description={t("checkin.subtitle")}
        actions={
          ctx.can("settings.manage") ? (
            <Link href="/devices" className={buttonVariants({ variant: "outline", className: "h-9" })}>
              <TabletSmartphoneIcon />
              {t("devices.kinds.kiosk")}
            </Link>
          ) : null
        }
      />
      {live ? <LiveRefresh /> : null}
      <CheckInStation />
      <Card>
        <CardHeader>
          <CardTitle>{t("checkin.todayLog", { n: granted })}</CardTitle>
        </CardHeader>
        <CardContent>
          {log.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("checkin.noneToday")}</p>
          ) : (
            <ul className="divide-y">
              {log.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="w-12 text-xs text-muted-foreground tabular">
                    {f.dateTime(l.at, { hour: "2-digit", minute: "2-digit", timeZone: ctx.gym.timezone })}
                  </span>
                  <MemberAvatar id={l.clientId} name={l.clientName} hasPhoto={l.hasPhoto} version={l.photoVersion} className="size-7" />
                  <Link href={`/members/${l.clientId}`} className="flex-1 truncate font-medium hover:underline">
                    {l.clientName}
                  </Link>
                  {l.granted ? (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                      <CheckCircle2Icon className="size-3.5" />
                      {t(`checkin.method.${l.method}`)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-red-700">
                      <XCircleIcon className="size-3.5" />
                      {t(`checkin.reasons.${l.denyReason}`)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
