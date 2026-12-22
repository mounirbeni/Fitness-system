import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeftIcon, PrinterIcon, MessageCircleIcon, PhoneIcon, CheckCircle2Icon, XCircleIcon, AlertTriangleIcon } from "lucide-react";
import { MemberAvatar } from "@/components/app/member-avatar";
import { StatusBadge } from "@/components/app/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { buttonVariants } from "@/components/ui/button";
import {
  EditMemberDialog,
  MemberMenu,
  PaymentDialog,
  SellDialog,
  SubscriptionActions,
  VoidPaymentButton,
} from "@/components/members/member-actions";
import { InvoiceButton } from "@/components/invoices/invoice-button";
import { CopyButton } from "@/components/app/copy-button";
import { appUrl } from "@/lib/auth";
import { getGymContext } from "@/lib/context";
import { addDays, diffDays } from "@/lib/dates";
import { formatDh } from "@/lib/money";
import { whatsappLink } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";
import { getClientDetail, listPlans, type ClientStatus } from "@/server/queries";
import { memberCardProps } from "@/server/queries/member-card";
import { MemberCard } from "@/components/members/member-card";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MemberPage({ params }: PageProps<"/members/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const ctx = await getGymContext();
  const [detail, plans] = await Promise.all([getClientDetail(ctx, id), ctx.can("subscriptions.sell") ? listPlans(ctx, { activeOnly: true }) : []]);
  if (!detail) notFound();
  const t = await getTranslations();
  const f = await getFormatter();
  const { client: c, current, subscriptions, payments, visits, balance, today } = detail;
  const name = `${c.firstName} ${c.lastName}`;
  const day = (iso: string) => f.dateTime(new Date(`${iso}T12:00:00Z`), { day: "numeric", month: "short", year: "numeric" });

  const status: ClientStatus = c.archivedAt
    ? "archived"
    : !current
      ? subscriptions.some((s) => s.status !== "canceled")
        ? "expired"
        : "none"
      : current.status === "frozen"
        ? "frozen"
        : current.startDate > today
          ? "upcoming"
          : diffDays(today, current.endDate) <= 7
            ? "expiring"
            : "active";

  const lastActiveEnd = subscriptions.filter((s) => s.status !== "canceled").map((s) => s.endDate).sort().at(-1);
  const renewStart = lastActiveEnd && lastActiveEnd >= today ? addDays(lastActiveEnd, 1) : today;
  const card = await memberCardProps(ctx, c, subscriptions, today);

  const totalDays = current ? diffDays(current.startDate, current.endDate) + 1 : 0;
  const elapsed = current ? Math.min(totalDays, Math.max(0, diffDays(current.startDate, today) + 1)) : 0;
  const daysLeft = current ? Math.max(0, diffDays(today, current.endDate)) : 0;

  const wa = whatsappLink(c.phone, t("whatsapp.hello", { name: c.firstName, gym: ctx.gym.name }));
  // The member's own page: card, bookings, renewal. The member opens it on their phone; it stops working when the QR code is regenerated.
  const cardUrl = (ctx.gym.cardQr || ctx.gym.memberBooking) && !c.archivedAt ? `${appUrl}/c/${c.qrToken}` : null;
  const waCard = cardUrl ? whatsappLink(c.phone, t(ctx.gym.cardQr ? "whatsapp.card" : "whatsapp.page", { name: c.firstName, gym: ctx.gym.name, url: cardUrl })) : null;
  const waDebt =
    balance > 0 ? whatsappLink(c.phone, t("whatsapp.debt", { name: c.firstName, gym: ctx.gym.name, amount: formatDh(balance) })) : null;

  return (
    <div className="space-y-6">
      <Link href="/members" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" />
        {t("nav.members")}
      </Link>

      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        <MemberAvatar id={c.id} name={name} hasPhoto={c.hasPhoto} version={c.photoUpdatedAt?.getTime()} className="size-20 rounded-2xl text-xl" />
        <div className="flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
            <StatusBadge status={status} />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="tabular">#{c.memberNumber}</span>
            {c.phone ? (
              <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 hover:text-foreground">
                <PhoneIcon className="size-3.5" />
                <bdi dir="ltr">{c.phone}</bdi>
              </a>
            ) : null}
            {wa ? (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-emerald-700 hover:underline">
                <MessageCircleIcon className="size-3.5" />
                WhatsApp
              </a>
            ) : null}
            <span>{t("members.since", { date: f.dateTime(c.createdAt, { month: "long", year: "numeric" }) })}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {ctx.can("subscriptions.sell") && !c.archivedAt ? (
            <SellDialog
              clientId={c.id}
              plans={plans}
              defaultStart={renewStart}
              canDiscount={ctx.can("subscriptions.manage")}
              label={subscriptions.length ? t("sale.renew") : t("sale.title")}
            />
          ) : null}
          {ctx.can("payments.create") ? (
            <PaymentDialog clientId={c.id} subscriptions={subscriptions.map((s) => ({ id: s.id, planName: s.planName, due: s.due }))} />
          ) : null}
          {ctx.can("clients.write") ? (
            <EditMemberDialog
              id={c.id}
              photoUrl={c.hasPhoto ? `/api/members/${c.id}/photo?v=${c.photoUpdatedAt?.getTime() ?? 0}` : null}
              defaults={c}
            />
          ) : null}
          <MemberMenu id={c.id} archived={!!c.archivedAt} canArchive={ctx.can("clients.archive")} canWrite={ctx.can("clients.write")} />
        </div>
      </div>

      {c.medicalNotes ? (
        <div className="flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
          <p>
            <span className="font-semibold">{t("members.medicalNotes")}: </span>
            {c.medicalNotes}
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t("subs.current")}</CardTitle>
            {current ? (
              <CardDescription>
                {day(current.startDate)} {t("common.arrow")} {day(current.endDate)}
                {current.totalFrozenDays > 0 ? ` · ${t("subs.frozenDays", { n: current.totalFrozenDays })}` : ""}
              </CardDescription>
            ) : null}
          </CardHeader>
          <CardContent>
            {!current ? (
              <p className="py-4 text-sm text-muted-foreground">{t("subs.none")}</p>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold">{current.planName}</p>
                    <p className="text-sm text-muted-foreground">
                      {current.status === "frozen"
                        ? t("subs.frozenSince", { date: day(current.frozenAt!) })
                        : current.startDate > today
                          ? t("subs.startsOn", { date: day(current.startDate) })
                          : daysLeft === 0
                            ? t("dashboard.endsToday")
                            : t("subs.daysLeft", { n: daysLeft })}
                    </p>
                  </div>
                  {ctx.can("subscriptions.manage") ? <SubscriptionActions id={current.id} status={current.status} /> : null}
                </div>
                <Progress value={totalDays ? (elapsed / totalDays) * 100 : 0} />
                <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-muted-foreground">{t("sale.total")}</dt>
                    <dd className="font-semibold tabular">{formatDh(current.price)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t("subs.paid")}</dt>
                    <dd className="font-semibold tabular">{formatDh(current.paid)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t("sale.remaining")}</dt>
                    <dd className={cn("font-semibold tabular", current.due > 0 ? "text-amber-700" : "text-emerald-700")}>{formatDh(current.due)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t("subs.sessions")}</dt>
                    <dd className="font-semibold tabular">
                      {current.sessionsLimit === null ? t("subs.unlimited") : `${current.sessionsUsed} / ${current.sessionsLimit}`}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
            {balance > 0 ? (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <span>
                  {t("members.totalDebt")} <span className="font-semibold tabular">{formatDh(balance)}</span>
                </span>
                {waDebt ? (
                  <a href={waDebt} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm", className: "bg-background" })}>
                    <MessageCircleIcon className="text-emerald-600" />
                    {t("whatsapp.remindDebt")}
                  </a>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("members.cardTitle")}</CardTitle>
            <CardDescription>{t(ctx.gym.cardQr ? "members.cardDesc" : "members.cardDescNoQr")}</CardDescription>
          </CardHeader>
          <CardContent className="grid justify-items-center gap-4">
            <MemberCard {...card} className="max-w-sm" />
            <div className="flex flex-wrap justify-center gap-2">
              {waCard ? (
                <a href={waCard} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm" })}>
                  <MessageCircleIcon />
                  {t("members.sendCard")}
                </a>
              ) : null}
              {cardUrl ? <CopyButton value={cardUrl} label={t("members.copyCardLink")} /> : null}
              <Link href={`/print/card/${c.id}`} target="_blank" className={buttonVariants({ variant: "outline", size: "sm" })}>
                <PrinterIcon />
                {t("members.printCard")}
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="subs">
        <TabsList>
          <TabsTrigger value="subs">{t("subs.history")}</TabsTrigger>
          <TabsTrigger value="payments">{t("nav.payments")}</TabsTrigger>
          <TabsTrigger value="visits">{t("members.visits")}</TabsTrigger>
          <TabsTrigger value="info">{t("members.info")}</TabsTrigger>
        </TabsList>

        <TabsContent value="subs">
          <Card className="p-0">
            <ul className="divide-y">
              {subscriptions.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">{t("subs.none")}</li> : null}
              {subscriptions.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className={cn("font-medium", s.status === "canceled" && "text-muted-foreground line-through")}>{s.planName}</p>
                    <p className="text-xs text-muted-foreground">
                      {day(s.startDate)} {t("common.arrow")} {day(s.endDate)}
                      {s.discount > 0 ? ` · ${t("subs.discounted", { amount: formatDh(s.discount) })}` : ""}
                      {s.cancelReason ? ` · ${s.cancelReason}` : ""}
                    </p>
                  </div>
                  <span className="tabular">{formatDh(s.price)}</span>
                  {s.due > 0 ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 tabular">−{formatDh(s.due)}</span> : null}
                  <span className="w-20 text-end text-xs text-muted-foreground">{t(`subs.status.${s.status}`)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card className="p-0">
            <ul className="divide-y">
              {payments.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">{t("payments.none")}</li> : null}
              {payments.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <span className="w-14 text-xs text-muted-foreground tabular">N° {p.receiptNumber}</span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("font-medium tabular", p.voidedAt && "text-muted-foreground line-through")}>{formatDh(p.amount)}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {t(`methods.${p.method}`)} · {f.dateTime(p.createdAt, { dateStyle: "medium", timeStyle: "short", timeZone: ctx.gym.timezone })} · {p.receivedByName}
                      {p.voidedAt ? ` · ${t("payments.voidedLabel")}: ${p.voidReason}` : ""}
                    </p>
                  </div>
                  <Link href={`/print/receipt/${p.id}`} target="_blank" className="text-xs font-medium text-primary hover:underline">
                    {t("payments.receipt")}
                  </Link>
                  {ctx.gym.ice && ctx.can("payments.create") && (p.invoiceId || !p.voidedAt) ? (
                    <InvoiceButton paymentId={p.id} invoiceId={p.invoiceId} buyer={{ name, address: c.address }} />
                  ) : null}
                  {!p.voidedAt && !p.cashClosed && ctx.can("payments.void") ? <VoidPaymentButton id={p.id} receiptNumber={p.receiptNumber} amount={p.amount} /> : null}
                </li>
              ))}
            </ul>
          </Card>
        </TabsContent>

        <TabsContent value="visits">
          <Card className="p-0">
            <ul className="divide-y">
              {visits.length === 0 ? <li className="p-6 text-center text-sm text-muted-foreground">{t("members.noVisits")}</li> : null}
              {visits.map((v) => (
                <li key={v.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  {v.granted ? <CheckCircle2Icon className="size-4 text-emerald-600" /> : <XCircleIcon className="size-4 text-red-600" />}
                  <span className="flex-1">{f.dateTime(v.at, { dateStyle: "medium", timeStyle: "short", timeZone: ctx.gym.timezone })}</span>
                  <span className="text-xs text-muted-foreground">{v.granted ? t(`checkin.method.${v.method}`) : t(`checkin.reasons.${v.denyReason}`)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </TabsContent>

        <TabsContent value="info">
          <Card>
            <CardContent>
              <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    ["common.email", c.email],
                    ["members.birthDate", c.birthDate ? day(c.birthDate) : null],
                    ["members.gender", c.gender ? t(`members.${c.gender}`) : null],
                    ["members.nationalId", c.nationalId],
                    ["common.address", c.address],
                    ["members.emergencyName", c.emergencyName],
                    ["members.emergencyPhone", c.emergencyPhone],
                    ["common.notes", c.notes],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-muted-foreground">{t(k)}</dt>
                    <dd className="mt-0.5 whitespace-pre-line">{v || "—"}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
