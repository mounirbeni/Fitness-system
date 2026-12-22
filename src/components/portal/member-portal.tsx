"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckIcon, ClockIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { portalBookAction, portalCancelAction, portalEmailsAction, portalRenewAction } from "@/server/actions/portal";

export type PortalClass = {
  id: string;
  name: string;
  heldOn: string;
  startTime: string;
  durationMin: number;
  coachName: string | null;
  free: number | null;
  mine: "booked" | "waiting" | null;
  allowed: boolean;
};

export function PortalClasses({ token, classes }: { token: string; classes: PortalClass[] }) {
  const t = useTranslations();
  const f = useFormatter();
  const { call, pending, busyKey } = useCall();
  const days = [...new Set(classes.map((c) => c.heldOn))];
  return (
    <section className="grid gap-4 rounded-3xl border bg-card p-5 text-start shadow-sm">
      <h2 className="font-semibold">{t("portal.classes")}</h2>
      {classes.some((c) => c.allowed) ? null : <p className="text-sm text-muted-foreground">{t("errors.booking_needs_subscription")}</p>}
      {days.map((day) => (
        <div key={day} className="grid gap-1">
          <h3 className="text-xs font-medium text-muted-foreground">
            {f.dateTime(new Date(`${day}T12:00:00Z`), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}
          </h3>
          <ul className="divide-y">
            {classes
              .filter((c) => c.heldOn === day)
              .map((c) => {
                const key = `${c.id}|${c.heldOn}`;
                const ref = { token, classId: c.id, heldOn: c.heldOn };
                const label = `${c.name} — ${c.startTime}`;
                return (
                  <li key={key} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-medium break-words">{c.name}</p>
                      <p className="text-xs text-muted-foreground">
                        <bdi dir="ltr">{c.startTime}</bdi> · {t("portal.minutes", { n: c.durationMin })}
                        {c.coachName ? ` · ${c.coachName}` : ""}
                      </p>
                      {c.mine === "booked" ? (
                        <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckIcon className="size-3.5" />
                          {t("portal.booked")}
                        </p>
                      ) : c.mine === "waiting" ? (
                        <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                          <ClockIcon className="size-3.5" />
                          {t("portal.waiting")}
                        </p>
                      ) : c.free !== null ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">{c.free ? t("portal.free", { n: c.free }) : t("classes.full")}</p>
                      ) : null}
                    </div>
                    {c.mine ? (
                      <Button
                        variant="outline"
                        className="h-10"
                        disabled={pending}
                        aria-label={`${t("portal.cancel")} — ${label}`}
                        onClick={() => call(() => portalCancelAction(ref), { key, success: t("portal.canceled") })}
                      >
                        {t("portal.cancel")}
                      </Button>
                    ) : c.allowed ? (
                      <Button
                        className="h-10"
                        variant={c.free === 0 ? "secondary" : "default"}
                        disabled={pending}
                        aria-busy={busyKey === key}
                        aria-label={`${c.free === 0 ? t("portal.join") : t("portal.book")} — ${label}`}
                        onClick={() =>
                          call(() => portalBookAction(ref), { key, onSuccess: (d) => toast.success(d?.waiting ? t("portal.waitingDone") : t("portal.bookedDone")) })
                        }
                      >
                        {c.free === 0 ? t("portal.join") : t("portal.book")}
                      </Button>
                    ) : null}
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </section>
  );
}

export function PortalRenewal({ token, plans, requested, planName }: { token: string; plans: { id: string; name: string }[]; requested: boolean; planName: string | null }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const [planId, setPlanId] = useState("");
  return (
    <section className="grid gap-3 rounded-3xl border bg-card p-5 text-start shadow-sm">
      <h2 className="font-semibold">{t("portal.renewTitle")}</h2>
      <p className="text-sm text-muted-foreground">{requested ? t("portal.renewSent", { plan: planName ?? "", has: planName ? "yes" : "no" }) : t("portal.renewText")}</p>
      {requested ? null : (
        <>
          {plans.length ? (
            <NativeSelect aria-label={t("portal.renewPlan")} value={planId} onChange={(e) => setPlanId(e.target.value)}>
              <option value="">{t("portal.renewSame")}</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          ) : null}
          <Button className="h-10" disabled={pending} onClick={() => call(() => portalRenewAction({ token, planId }), { success: t("portal.renewDone") })}>
            {t("portal.renew")}
          </Button>
        </>
      )}
    </section>
  );
}

export function PortalEmails({ token, on }: { token: string; on: boolean }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  return (
    <button
      type="button"
      disabled={pending}
      className="mx-auto min-h-10 text-xs text-muted-foreground underline underline-offset-4 disabled:opacity-50"
      onClick={() => call(() => portalEmailsAction({ token, on: !on }), { success: t("common.saved") })}
    >
      {t(on ? "portal.emailsStop" : "portal.emailsStart")}
    </button>
  );
}
