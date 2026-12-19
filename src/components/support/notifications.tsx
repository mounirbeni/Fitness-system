"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { BellIcon, MegaphoneIcon, MessageCircleReplyIcon, XIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AnnouncementKind } from "@/db/schema/support";
import { markAnnouncementsReadAction } from "@/server/actions/support";

export type BellItem = { id: string; title: string; body: string; kind: AnnouncementKind; createdAt: string; read: boolean; direct: boolean };

const KIND: Record<AnnouncementKind, string> = {
  info: "bg-sky-100 text-sky-900 dark:bg-sky-500/15 dark:text-sky-300",
  update: "bg-violet-100 text-violet-900 dark:bg-violet-500/15 dark:text-violet-300",
  important: "bg-red-100 text-red-900 dark:bg-red-500/15 dark:text-red-300",
};

export function KindPill({ kind }: { kind: AnnouncementKind }) {
  const t = useTranslations();
  return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", KIND[kind])}>{t(`notifications.kinds.${kind}`)}</span>;
}

export function NotificationBell({ items, replies, canSupport }: { items: BellItem[]; replies: number; canSupport: boolean }) {
  const t = useTranslations();
  const f = useFormatter();
  const router = useRouter();
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const unread = items.filter((i) => !i.read && !seen.has(i.id));
  const count = unread.length + (canSupport ? replies : 0);

  const onOpenChange = (open: boolean) => {
    if (!open || unread.length === 0) return;
    const ids = unread.map((i) => i.id);
    // Mark as read once the list has been shown; the dots stay visible for this opening.
    setTimeout(() => {
      setSeen((s) => new Set([...s, ...ids]));
      void markAnnouncementsReadAction({ ids }).then((r) => r.ok && router.refresh());
    }, 1200);
  };

  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="icon" className="relative" aria-label={t("notifications.title")}>
            <BellIcon className="size-5" />
            {count > 0 ? (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-bold text-primary-foreground">
                {count > 9 ? "9+" : count}
              </span>
            ) : null}
          </Button>
        }
      />
      <PopoverContent align="end" className="w-[min(92vw,380px)] gap-0 p-0">
        <div className="border-b px-4 py-3 text-sm font-semibold">{t("notifications.title")}</div>
        <div className="max-h-[min(70vh,460px)] overflow-y-auto">
          {canSupport && replies > 0 ? (
            <Link href="/support" className="flex items-center gap-3 border-b bg-primary/5 px-4 py-3 text-sm font-medium hover:bg-primary/10">
              <MessageCircleReplyIcon className="size-4 shrink-0 text-primary" />
              {t("notifications.supportReplies", { n: replies })}
            </Link>
          ) : null}
          {items.length === 0 && !(canSupport && replies > 0) ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">{t("notifications.empty")}</p>
          ) : (
            <ul className="divide-y">
              {items.map((i) => (
                <li key={i.id} className={cn("space-y-1 px-4 py-3", !i.read && "bg-muted/40")}>
                  <div className="flex items-center gap-2">
                    {!i.read ? <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden /> : null}
                    <KindPill kind={i.kind} />
                    {i.direct ? <span className="text-[11px] font-medium text-muted-foreground">{t("notifications.direct")}</span> : null}
                    <span className="ml-auto text-[11px] text-muted-foreground">{f.dateTime(new Date(i.createdAt), { dateStyle: "medium" })}</span>
                  </div>
                  <p className="text-sm font-semibold">{i.title}</p>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">{i.body}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Unread "important" announcements, shown as a bar above the app until dismissed. */
export function ImportantBanner({ items }: { items: BellItem[] }) {
  const t = useTranslations();
  const router = useRouter();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const visible = items.filter((i) => i.kind === "important" && !i.read && !hidden.has(i.id));
  if (visible.length === 0) return null;
  const a = visible[0];
  return (
    <div className="flex items-start gap-3 border-b border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-950 sm:px-6 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-100">
      <MegaphoneIcon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium opacity-80">{t("notifications.from")}</p>
        <p className="font-semibold">{a.title}</p>
        <p className="line-clamp-3 whitespace-pre-wrap opacity-90">{a.body}</p>
      </div>
      <Button
        size="sm"
        variant="ghost"
        className="shrink-0 hover:bg-red-100 dark:hover:bg-red-500/20"
        onClick={() => {
          setHidden((s) => new Set([...s, a.id]));
          void markAnnouncementsReadAction({ ids: [a.id] }).then((r) => r.ok && router.refresh());
        }}
      >
        <XIcon className="size-4" />
        {t("notifications.dismiss")}
      </Button>
    </div>
  );
}
