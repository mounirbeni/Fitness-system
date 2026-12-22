import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ChevronLeftIcon, ChevronRightIcon, ClockIcon, UserIcon, UsersIcon } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ClassDialog } from "@/components/classes/class-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getGymContext } from "@/lib/context";
import { addDays, isIsoDate, todayIn, weekStart } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { listCoaches, listWeek } from "@/server/queries/classes";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.classes") };
}

export default async function ClassesPage({ searchParams }: PageProps<"/classes">) {
  const ctx = await getGymContext();
  const t = await getTranslations();
  const f = await getFormatter();
  const sp = await searchParams;
  const today = todayIn(ctx.gym.timezone);
  const monday = weekStart(typeof sp.week === "string" && isIsoDate(sp.week) ? sp.week : today);
  const canManage = ctx.can("classes.manage");
  const [classes, coaches] = await Promise.all([listWeek(ctx, monday), canManage ? listCoaches(ctx) : []]);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
  const date = (iso: string) => new Date(`${iso}T12:00:00Z`);
  const nav = buttonVariants({ variant: "outline", size: "icon", className: "size-9" });

  return (
    <div>
      <PageHeader
        title={t("nav.classes")}
        description={t("classes.subtitle")}
        actions={canManage && ctx.writable ? <ClassDialog coaches={coaches} activities={ctx.gym.activities} /> : null}
      />
      {classes.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center text-sm text-muted-foreground">{t("classes.empty")}</CardContent>
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Link href={`/classes?week=${addDays(monday, -7)}`} className={nav} aria-label={t("classes.prevWeek")}>
              <ChevronLeftIcon />
            </Link>
            <Link href={`/classes?week=${addDays(monday, 7)}`} className={nav} aria-label={t("classes.nextWeek")}>
              <ChevronRightIcon />
            </Link>
            <p className="font-medium">
              {f.dateTimeRange(date(monday), date(days[6]), { day: "numeric", month: "long", timeZone: "UTC" })}
            </p>
            {monday !== weekStart(today) ? (
              <Link href="/classes" className="text-sm text-primary hover:underline">
                {t("classes.thisWeek")}
              </Link>
            ) : null}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {days.map((day, i) => {
              const list = classes.filter((c) => c.weekday === i + 1);
              return (
                <section key={day} aria-labelledby={`day-${i}`} className={cn("space-y-2", list.length === 0 && "hidden sm:block")}>
                  <h2
                    id={`day-${i}`}
                    className={cn("flex items-baseline justify-between rounded-lg px-3 py-2 text-sm font-semibold", day === today ? "bg-primary text-primary-foreground" : "bg-muted")}
                  >
                    <span>{f.dateTime(date(day), { weekday: "long", timeZone: "UTC" })}</span>
                    <span className="tabular">{f.dateTime(date(day), { day: "numeric", timeZone: "UTC" })}</span>
                  </h2>
                  {list.length === 0 ? <p className="px-3 text-xs text-muted-foreground">{t("classes.noneDay")}</p> : null}
                  {list.map((c) => {
                    const full = c.capacity !== null && c.booked >= c.capacity;
                    return (
                      <Link
                        key={c.id}
                        href={`/classes/${c.id}?date=${day}`}
                        className="block space-y-1.5 rounded-xl border bg-card p-3 text-sm shadow-sm transition-colors hover:border-primary/50"
                      >
                        <p className="font-semibold break-words">{c.name}</p>
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground tabular">
                          <ClockIcon className="size-3.5 shrink-0" />
                          <bdi dir="ltr">{c.startTime}</bdi> · {t("classes.minutes", { n: c.durationMin })}
                        </p>
                        {c.coachName ? (
                          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <UserIcon className="size-3.5 shrink-0" />
                            <span className="truncate">{c.coachName}</span>
                          </p>
                        ) : null}
                        <p className={cn("flex items-center gap-1.5 text-xs font-medium", full && "text-amber-700")}>
                          <UsersIcon className="size-3.5 shrink-0" />
                          {c.capacity ? <bdi dir="ltr">{t("classes.bookedOf", { n: c.booked, max: c.capacity })}</bdi> : t("classes.booked", { n: c.booked })}
                          {full ? ` · ${t("classes.full")}` : null}
                        </p>
                        {c.present > 0 ? <p className="text-xs font-medium text-emerald-700">{t("classes.attendedN", { n: c.present })}</p> : null}
                      </Link>
                    );
                  })}
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
