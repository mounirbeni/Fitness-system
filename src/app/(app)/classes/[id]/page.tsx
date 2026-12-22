import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { RemoveWaitingButton } from "@/components/classes/waiting";
import { MemberAvatar } from "@/components/app/member-avatar";
import { PageHeader } from "@/components/app/page-header";
import { ClassDialog, RemoveClassButton } from "@/components/classes/class-dialog";
import { AddToClass, AttendanceButtons, CopyLastWeekButton } from "@/components/classes/roster";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getGymContext } from "@/lib/context";
import { addDays, isIsoDate, isoWeekday, todayIn, weekStart } from "@/lib/dates";
import { idSchema } from "@/lib/validation";
import { getClass, listCoaches, listRoster } from "@/server/queries/classes";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.classes") };
}

export default async function ClassPage({ params, searchParams }: PageProps<"/classes/[id]">) {
  const ctx = await getGymContext();
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const c = await getClass(ctx, id);
  if (!c) notFound();
  const sp = await searchParams;
  // Any other date (hand-typed, or the class moved to another day) shows this week's class.
  const wanted = typeof sp.date === "string" && isIsoDate(sp.date) ? sp.date : null;
  const heldOn = wanted && isoWeekday(wanted) === c.weekday ? wanted : addDays(weekStart(wanted ?? todayIn(ctx.gym.timezone)), c.weekday - 1);
  const canManage = ctx.can("classes.manage") && ctx.writable;
  const [t, f, registered, coaches] = await Promise.all([getTranslations(), getFormatter(), listRoster(ctx, id, heldOn), canManage ? listCoaches(ctx) : []]);
  const waiting = registered.filter((r) => r.status === "waiting");
  const roster = registered.flatMap((r) => (r.status === "waiting" ? [] : [{ ...r, status: r.status }]));
  const present = roster.filter((r) => r.status === "present").length;
  const nav = buttonVariants({ variant: "outline", size: "icon", className: "size-9" });

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/classes?week=${heldOn}`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-4" />
          {t("classes.back")}
        </Link>
        <PageHeader
          title={c.name}
          description={
            <>
              <bdi dir="ltr">{c.startTime}</bdi> · {t("classes.minutes", { n: c.durationMin })}
              {c.coachName ? ` · ${c.coachName}` : ""}
            </>
          }
          actions={
            canManage ? (
              <>
                <ClassDialog value={c} coaches={coaches} activities={ctx.gym.activities} />
                <RemoveClassButton id={c.id} name={c.name} />
              </>
            ) : null
          }
        />
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/classes/${id}?date=${addDays(heldOn, -7)}`} className={nav} aria-label={t("classes.prevWeek")}>
            <ChevronLeftIcon />
          </Link>
          <Link href={`/classes/${id}?date=${addDays(heldOn, 7)}`} className={nav} aria-label={t("classes.nextWeek")}>
            <ChevronRightIcon />
          </Link>
          <p className="font-medium">
            {f.dateTime(new Date(`${heldOn}T12:00:00Z`), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card className="order-last h-fit lg:order-first">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-baseline justify-between gap-2">
              <span>{t("classes.roster")}</span>
              <span className="text-sm font-normal text-muted-foreground">
                {c.capacity ? <bdi dir="ltr">{t("classes.bookedOf", { n: roster.length, max: c.capacity })}</bdi> : t("classes.booked", { n: roster.length })}
                {" · "}
                {t("classes.attendedN", { n: present })}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {roster.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">{t("classes.rosterEmpty")}</p>
            ) : (
              <ul className="divide-y">
                {roster.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 py-2.5">
                    <MemberAvatar id={r.clientId} name={r.name} hasPhoto={r.hasPhoto} version={r.photoVersion} className="size-9" />
                    <div className="min-w-0 flex-1 text-sm">
                      <Link href={`/members/${r.clientId}`} className="block truncate font-medium hover:underline">
                        {r.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">#{r.memberNumber}</p>
                      {r.validSub ? null : <p className="text-xs font-medium text-amber-700">{t("classes.noSub")}</p>}
                    </div>
                    {ctx.writable ? <AttendanceButtons id={r.id} name={r.name} status={r.status} /> : <span className="text-xs">{r.status === "booked" ? null : t(`classes.${r.status}`)}</span>}
                  </li>
                ))}
              </ul>
            )}
            {waiting.length ? (
              <div className="mt-4 border-t pt-4">
                <p className="text-sm font-medium">{t("classes.waitingList")}</p>
                <p className="text-xs text-muted-foreground">{t("classes.waitingHint")}</p>
                <ol className="mt-1 divide-y">
                  {waiting.map((r, i) => (
                    <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
                      <span className="w-5 text-center text-xs text-muted-foreground tabular">{i + 1}</span>
                      <Link href={`/members/${r.clientId}`} className="min-w-0 flex-1 truncate font-medium hover:underline">
                        {r.name}
                      </Link>
                      {ctx.writable ? <RemoveWaitingButton id={r.id} name={r.name} /> : null}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </CardContent>
        </Card>
        {ctx.writable ? (
          <Card className="h-fit">
            <CardContent className="space-y-4">
              <AddToClass classId={id} heldOn={heldOn} booked={registered.map((r) => r.clientId)} />
              <CopyLastWeekButton classId={id} heldOn={heldOn} />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
