"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckIcon, CopyPlusIcon, PlusIcon, SearchIcon, UserMinusIcon, XIcon } from "lucide-react";
import { MemberAvatar } from "@/components/app/member-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCall } from "@/components/forms/use-call";
import { safeAction } from "@/components/forms/safe-action";
import { cn } from "@/lib/utils";
import { searchClientsAction, type QuickClient } from "@/server/actions/checkin";
import { bookClassAction, copyLastWeekAction, markAttendanceAction, unbookClassAction } from "@/server/actions/classes";


/** Search box adding members to one date of a class. */
export function AddToClass({ classId, heldOn, booked }: { classId: string; heldOn: string; booked: string[] }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ q: string; items: QuickClient[] }>({ q: "", items: [] });
  const q = query.trim();
  const searchable = (q.length >= 2 || /^\d$/.test(q)) && q.length <= 40;
  const answered = searchable && found.q === q;

  useEffect(() => {
    if (!searchable) return;
    const id = setTimeout(async () => {
      const res = await safeAction(() => searchClientsAction({ q }));
      if (res.ok && res.data) setFound({ q, items: res.data });
    }, 220);
    return () => clearTimeout(id);
  }, [q, searchable]);

  return (
    <div className="space-y-2">
      <label htmlFor="class-add" className="text-sm font-medium">
        {t("classes.addMember")}
      </label>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input id="class-add" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("classes.searchPh")} className="h-10 ps-8" />
      </div>
      {answered && found.items.length > 0 ? (
        <ul className="divide-y rounded-lg border">
          {found.items.map((m) => {
            const already = booked.includes(m.id);
            return (
              <li key={m.id}>
                <button
                  type="button"
                  disabled={already || pending}
                  onClick={() => call(() => bookClassAction({ classId, heldOn, clientId: m.id }), { onSuccess: () => setQuery("") })}
                  className="flex w-full items-center gap-3 px-3 py-2 text-start text-sm hover:bg-muted disabled:opacity-50"
                >
                  <MemberAvatar id={m.id} name={m.name} hasPhoto={m.hasPhoto} version={m.photoVersion} className="size-8" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{m.name}</span>
                    <span className="block text-xs text-muted-foreground">#{m.memberNumber}</span>
                  </span>
                  {already ? <CheckIcon className="size-4 text-emerald-600" /> : <PlusIcon className="size-4 text-primary" />}
                </button>
              </li>
            );
          })}
        </ul>
      ) : answered ? (
        <p className="text-sm text-muted-foreground">{t("members.noResults")}</p>
      ) : null}
    </div>
  );
}

export function CopyLastWeekButton({ classId, heldOn }: { classId: string; heldOn: string }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  return (
    <Button
      variant="outline"
      className="h-9"
      disabled={pending}
      onClick={() => call(() => copyLastWeekAction({ classId, heldOn }), { onSuccess: (d) => toast.success(t("classes.copied", { n: d?.added ?? 0 })) })}
    >
      <CopyPlusIcon />
      {t("classes.copyLast")}
    </Button>
  );
}

/** Tap once to mark, tap again to clear. */
export function AttendanceButtons({ id, name, status }: { id: string; name: string; status: "booked" | "present" | "absent" }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const mark = (to: "present" | "absent") => call(() => markAttendanceAction({ id, status: status === to ? "booked" : to }));
  return (
    <div className="flex items-center gap-1.5">
      <Button
        variant="outline"
        className={cn("h-9", status === "present" && "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 hover:text-white")}
        disabled={pending}
        aria-pressed={status === "present"}
        aria-label={`${t("classes.present")} — ${name}`}
        onClick={() => mark("present")}
      >
        <CheckIcon />
        <span className="hidden sm:inline">{t("classes.present")}</span>
      </Button>
      <Button
        variant="outline"
        className={cn("h-9", status === "absent" && "border-red-600 bg-red-600 text-white hover:bg-red-700 hover:text-white")}
        disabled={pending}
        aria-pressed={status === "absent"}
        aria-label={`${t("classes.absent")} — ${name}`}
        onClick={() => mark("absent")}
      >
        <XIcon />
        <span className="hidden sm:inline">{t("classes.absent")}</span>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-9 text-muted-foreground"
        disabled={pending}
        aria-label={`${t("classes.unregister")} — ${name}`}
        title={t("classes.unregister")}
        onClick={() => call(() => unbookClassAction({ id }))}
      >
        <UserMinusIcon />
      </Button>
    </div>
  );
}
