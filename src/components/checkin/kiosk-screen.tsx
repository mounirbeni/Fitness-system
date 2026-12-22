"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CheckCircle2Icon, InfoIcon, Loader2Icon, MaximizeIcon, QrCodeIcon, SwitchCameraIcon, XCircleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { beep } from "@/components/checkin/beep";
import { useQrCamera } from "@/components/checkin/use-qr-camera";
import type { CheckInResult } from "@/server/check-in";
import { cn } from "@/lib/utils";

type Scan = {
  granted: boolean;
  reason: NonNullable<CheckInResult["reason"]> | null;
  duplicate: boolean;
  name: string;
  endDate: string | null;
  sessionsLeft: number | null;
};
type View = { kind: "scan"; scan: Scan } | { kind: "error"; error: "unknown" | "offline" | "readOnly" };

/** How long a result stays on screen before the next member. */
const SHOW_MS = 5000;
/** A code must leave the camera for this long before it counts as shown again. */
const GONE_MS = 3000;

export function KioskScreen({ gymName }: { gymName: string }) {
  const t = useTranslations();
  const f = useFormatter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [cam, setCam] = useState<"on" | "error">("on");
  const [pending, setPending] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const busy = useRef(false);
  const last = useRef({ value: "", at: 0 });

  const submit = useCallback(async (code: string) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      const res = await fetch("/kiosk/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        const scan = (await res.json()) as Scan;
        setView({ kind: "scan", scan });
        beep(scan.granted);
      } else {
        // The screen was removed or its key replaced: the page explains what to do.
        if (res.status === 401) return window.location.reload();
        setView({ kind: "error", error: res.status === 404 ? "unknown" : res.status === 403 ? "readOnly" : "offline" });
        beep(false);
      }
    } catch {
      setView({ kind: "error", error: "offline" });
      beep(false);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, []);

  const onCode = useCallback(
    (value: string) => {
      const now = Date.now();
      const held = value === last.current.value && now - last.current.at < GONE_MS;
      if (busy.current && !held) return;
      last.current = { value, at: now };
      if (!held) submit(value);
    },
    [submit],
  );

  useQrCamera({ videoRef, enabled: cam === "on", facing, onCode, onError: () => setCam("error") });

  // Nobody is there to press "try again": the camera is retried on its own.
  useEffect(() => {
    if (cam !== "error") return;
    const id = setTimeout(() => setCam("on"), 20_000);
    return () => clearTimeout(id);
  }, [cam]);

  useEffect(() => {
    if (!view) return;
    const id = setTimeout(() => setView(null), SHOW_MS);
    return () => clearTimeout(id);
  }, [view]);

  // USB scanners type the code, then Enter.
  useEffect(() => {
    let typed = "";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        if (typed.length >= 10) {
          e.preventDefault();
          submit(typed);
        }
        typed = "";
      } else if (e.key.length === 1) typed = (typed + e.key).slice(-200);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submit]);

  // Keeps the tablet awake (the lock is lost whenever the page is hidden).
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const acquire = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock
        ?.request("screen")
        .then((l) => (lock = l))
        .catch(() => {});
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      document.removeEventListener("visibilitychange", acquire);
      lock?.release().catch(() => {});
    };
  }, []);

  const scan = view?.kind === "scan" ? view.scan : null;
  const tone = !view ? "idle" : scan?.granted ? (scan.duplicate ? "info" : "ok") : "no";
  const Icon = tone === "ok" ? CheckCircle2Icon : tone === "info" ? InfoIcon : XCircleIcon;

  return (
    <main className="relative flex h-svh flex-col overflow-hidden bg-sidebar text-sidebar-foreground">
      <header className="flex items-center justify-between gap-3 p-4 sm:px-6">
        <p className="min-w-0 truncate text-lg font-bold text-white sm:text-2xl">{gymName}</p>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="size-11 text-white hover:bg-white/10 hover:text-white"
            aria-label={t("kiosk.switch")}
            title={t("kiosk.switch")}
            onClick={() => setFacing((v) => (v === "user" ? "environment" : "user"))}
          >
            <SwitchCameraIcon className="size-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-11 text-white hover:bg-white/10 hover:text-white"
            aria-label={t("kiosk.fullscreen")}
            title={t("kiosk.fullscreen")}
            onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
          >
            <MaximizeIcon className="size-5" />
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-6 pb-8 text-center landscape:flex-row landscape:gap-12">
        <div className="relative aspect-square min-h-0 w-full max-w-[min(26rem,52svh)] overflow-hidden rounded-3xl bg-black landscape:max-w-[min(30rem,70svh)]">
          {cam === "on" ? (
            <>
              <video ref={videoRef} playsInline muted className={cn("size-full object-cover", facing === "user" && "-scale-x-100")} />
              <div aria-hidden className="pointer-events-none absolute inset-[14%] rounded-3xl border-4 border-white/80" />
            </>
          ) : (
            <div className="grid size-full place-items-center p-6">
              <div className="space-y-4">
                <p>{t("kiosk.cameraError")}</p>
                <Button onClick={() => setCam("on")}>{t("kiosk.retry")}</Button>
              </div>
            </div>
          )}
          {pending ? (
            <div className="absolute inset-0 grid place-items-center bg-black/40">
              <Loader2Icon className="size-14 animate-spin text-white" />
            </div>
          ) : null}
        </div>
        <div className="max-w-md space-y-3">
          <QrCodeIcon className="mx-auto size-10 text-white/70 max-sm:hidden" />
          <h1 className="text-2xl font-bold text-white sm:text-4xl">{t("kiosk.ready")}</h1>
          <p className="text-base text-white/70 sm:text-lg">{t("kiosk.readyHint")}</p>
        </div>
      </div>

      <div aria-live="assertive">
        {view ? (
          <div
            className={cn(
              "absolute inset-0 grid place-items-center p-6 text-center text-white",
              tone === "ok" ? "bg-emerald-700" : tone === "info" ? "bg-sky-800" : "bg-red-700",
            )}
          >
            <div className="max-w-2xl space-y-5">
              <Icon className="mx-auto size-28 sm:size-40" />
              {scan ? (
                <>
                  <p className="text-4xl font-bold break-words sm:text-6xl">
                    {scan.granted ? t(scan.duplicate ? "kiosk.already" : "kiosk.welcome", { name: scan.name }) : t("kiosk.denied")}
                  </p>
                  {scan.reason ? <p className="text-2xl font-semibold sm:text-3xl">{t(`checkin.reasons.${scan.reason}`)}</p> : null}
                  {scan.granted && scan.endDate ? (
                    <p className="text-xl sm:text-2xl">
                      {t("kiosk.until", { date: f.dateTime(new Date(`${scan.endDate}T12:00:00Z`), { day: "numeric", month: "long", year: "numeric" }) })}
                    </p>
                  ) : null}
                  {scan.granted && scan.sessionsLeft !== null ? <p className="text-xl sm:text-2xl">{t("kiosk.sessions", { n: scan.sessionsLeft })}</p> : null}
                  {!scan.granted ? <p className="text-xl sm:text-2xl">{t("kiosk.askDesk")}</p> : null}
                </>
              ) : view.kind === "error" ? (
                <p className="text-3xl font-bold sm:text-5xl">{t(`kiosk.${view.error}`)}</p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}
