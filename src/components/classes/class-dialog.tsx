"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { archiveClassAction, saveClassAction } from "@/server/actions/classes";

export type ClassValues = {
  id: string;
  name: string;
  activity: string | null;
  coachId: string | null;
  coachName: string | null;
  weekday: number;
  startTime: string;
  durationMin: number;
  capacity: number | null;
};

export function ClassDialog({
  value,
  coaches,
  activities,
}: {
  value?: ClassValues;
  coaches: { id: string; name: string }[];
  activities: readonly string[];
}) {
  const t = useTranslations();
  const f = useFormatter();
  const [open, setOpen] = useState(false);
  const { formProps, pending, fieldErrors } = useFormAction(saveClassAction, {
    successMessage: t("classes.saved"),
    onSuccess: () => setOpen(false),
  });
  // Keep the current coach or activity selectable even if it is no longer offered.
  const team = value?.coachId && !coaches.some((c) => c.id === value.coachId) ? [...coaches, { id: value.coachId, name: value.coachName ?? "—" }] : coaches;
  const sports = value?.activity && !activities.includes(value.activity) ? [...activities, value.activity] : activities;
  return (
    <>
      {value ? (
        <Button variant="outline" className="h-9" onClick={() => setOpen(true)}>
          <PencilIcon />
          {t("common.edit")}
        </Button>
      ) : (
        <Button className="h-9" onClick={() => setOpen(true)}>
          <PlusIcon />
          {t("classes.new")}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{value ? t("classes.edit") : t("classes.new")}</DialogTitle>
            <DialogDescription>{t("classes.dialogDesc")}</DialogDescription>
          </DialogHeader>
          <form {...formProps} className="grid gap-4">
            {value ? <input type="hidden" name="id" value={value.id} /> : null}
            <Field label={t("classes.name")} name="name" required maxLength={80} defaultValue={value?.name} placeholder={t("classes.namePh")} error={fieldErrors.name} />
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("classes.day")} name="weekday" error={fieldErrors.weekday}>
                <NativeSelect id="f-weekday" name="weekday" defaultValue={value?.weekday ?? 1}>
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>
                      {/* 1 January 2024 was a Monday. */}
                      {f.dateTime(new Date(Date.UTC(2024, 0, d, 12)), { weekday: "long", timeZone: "UTC" })}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label={t("classes.time")} name="startTime" type="time" required defaultValue={value?.startTime ?? "18:00"} error={fieldErrors.startTime} />
            </div>
            <div className="grid grid-cols-2 items-start gap-3">
              <Field label={t("classes.duration")} name="durationMin" type="number" min={5} max={600} required defaultValue={value?.durationMin ?? 60} error={fieldErrors.durationMin} />
              <Field
                label={t("classes.capacity")}
                name="capacity"
                type="number"
                min={1}
                max={1000}
                defaultValue={value?.capacity ?? ""}
                hint={t("classes.capacityHint")}
                error={fieldErrors.capacity}
              />
            </div>
            <Field label={t("classes.coach")} name="coachId" error={fieldErrors.coachId}>
              <NativeSelect id="f-coachId" name="coachId" defaultValue={value?.coachId ?? ""}>
                <option value="">{t("classes.noCoach")}</option>
                {team.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t("plans.activity")} name="activity" error={fieldErrors.activity}>
              <NativeSelect id="f-activity" name="activity" defaultValue={value?.activity ?? ""}>
                <option value="">{t("activities.general")}</option>
                {sports.map((a) => (
                  <option key={a} value={a}>
                    {t(`activities.${a}`)}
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

export function RemoveClassButton({ id, name }: { id: string; name: string }) {
  const t = useTranslations();
  const router = useRouter();
  const { call, pending } = useCall();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="icon" className="size-9" onClick={() => setOpen(true)} aria-label={t("classes.remove")} title={t("classes.remove")}>
        <Trash2Icon />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("classes.removeTitle", { name })}</DialogTitle>
            <DialogDescription>{t("classes.removeDesc")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => call(() => archiveClassAction({ id }), { success: t("classes.removed"), onSuccess: () => router.push("/classes") })}
            >
              {t("classes.remove")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
