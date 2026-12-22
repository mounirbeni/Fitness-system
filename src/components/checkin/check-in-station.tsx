"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import {
  CameraIcon,
  CameraOffIcon,
  CheckCircle2Icon,
  KeyboardIcon,
  Loader2Icon,
  SearchIcon,
  XCircleIcon,
  AlertTriangleIcon,
  RepeatIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { MemberAvatar } from "@/components/app/member-avatar";
import { useErrorMessage } from "@/components/forms/form";
import { safeAction } from "@/components/forms/safe-action";
import { beep } from "@/components/checkin/beep";
import { useQrCamera } from "@/components/checkin/use-qr-camera";
import { formatDh } from "@/lib/money";
import { cn } from "@/lib/utils";
import { checkInAction, searchClientsAction, type CheckInResult, type QuickClient } from "@/server/actions/checkin";

export function CheckInStation() {
  const t = useTranslations();
  const f = useFormatter();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [camera, setCamera] = useState(false);
  const [camError, setCamError] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ q: string; items: QuickClient[] }>({ q: "", items: [] });
  // Results are tagged with their query, so stale or out-of-order responses are never shown.
  const trimmed = query.trim();
  const searched = found.q !== "" && found.q === trimmed;
  const matches = searched ? found.items : [];
  // One digit is enough: member numbers start at 1.
  const searchable = (trimmed.length >= 2 || /^\d$/.test(trimmed)) && trimmed.length <= 40;
  const videoRef = useRef<HTMLVideoElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastScan = useRef<{ value: string; at: number }>({ value: "", at: 0 });
  const busy = useRef(false);

  const submit = useCallback(
    (input: { token: string } | { clientId: string }) => {
      if (busy.current) return;
      busy.current = true;
      setError(null);
      start(async () => {
        try {
          const res = await safeAction(() => checkInAction(input));
          if (res.ok && res.data) {
            setResult(res.data);
            beep(res.data.granted);
            router.refresh();
          } else if (!res.ok) {
            setResult(null);
            setError(errorMessage(res));
            beep(false);
          }
        } finally {
          busy.current = false;
          setQuery("");
          setFound({ q: "", items: [] });
          inputRef.current?.focus();
        }
      });
    },
    [router, errorMessage],
  );

  useQrCamera({
    videoRef,
    enabled: camera,
    facing: "environment",
    onReady: () => setCamError(false),
    onError: () => {
      setCamError(true);
      setCamera(false);
    },
    onCode: (value) => {
      const now = Date.now();
      if (busy.current || (value === lastScan.current.value && now - lastScan.current.at < 4000)) return;
      lastScan.current = { value, at: now };
      submit({ token: value });
    },
  });

  // Debounced name/phone search. Long tokens (USB scanners type them + Enter) are handled on submit.
  useEffect(() => {
    if (!searchable) return;
    const id = setTimeout(async () => {
      const res = await safeAction(() => searchClientsAction({ q: trimmed }));
      if (res.ok && res.data) setFound({ q: trimmed, items: res.data });
    }, 220);
    return () => clearTimeout(id);
  }, [trimmed, searchable]);

  async function onSubmitInput(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmed) return;
    // QR tokens are long base64url strings; anything else is a search.
    if (/^[A-Za-z0-9_-]{24,}$/.test(trimmed)) return submit({ token: trimmed });
    let items = matches;
    if (!searched) {
      // Enter pressed before the debounced search answered.
      if (!searchable) return;
      const res = await safeAction(() => searchClientsAction({ q: trimmed }));
      if (!res.ok) return setError(errorMessage(res));
      items = res.data ?? [];
      setFound({ q: trimmed, items });
    }
    const exact = items.filter((m) => String(m.memberNumber) === trimmed.replace("#", ""));
    if (items.length === 1) submit({ clientId: items[0].id });
    else if (exact.length === 1) submit({ clientId: exact[0].id });
  }

  const granted = result?.granted;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
      <Card>
        <CardContent className="space-y-4">
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-sidebar">
            {camera ? (
              <>
                <video ref={videoRef} playsInline muted className="size-full object-cover" />
                <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
                  <div className="size-52 rounded-3xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                </div>
              </>
            ) : (
              <div className="grid size-full place-items-center p-6 text-center text-sidebar-foreground">
                <div className="space-y-3">
                  <CameraIcon className="mx-auto size-10 opacity-60" />
                  <p className="text-sm opacity-80">{camError ? t("checkin.cameraError") : t("checkin.cameraOff")}</p>
                  <Button onClick={() => setCamera(true)} className="bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90">
                    <CameraIcon />
                    {t("checkin.startCamera")}
                  </Button>
                </div>
              </div>
            )}
            {pending ? (
              <div className="absolute inset-0 grid place-items-center bg-black/30">
                <Loader2Icon className="size-8 animate-spin text-white" />
              </div>
            ) : null}
          </div>
          {camera ? (
            <Button variant="outline" size="sm" onClick={() => setCamera(false)}>
              <CameraOffIcon />
              {t("checkin.stopCamera")}
            </Button>
          ) : null}

          <form onSubmit={onSubmitInput} className="space-y-2">
            <label htmlFor="checkin-input" className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <KeyboardIcon className="size-3.5" />
              {t("checkin.inputLabel")}
            </label>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="checkin-input"
                ref={inputRef}
                autoFocus
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("checkin.inputPh")}
                className="h-10 ps-8"
              />
            </div>
          </form>
          {matches.length > 0 ? (
            <ul className="divide-y rounded-lg border">
              {matches.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => submit({ clientId: m.id })}
                    className="flex w-full items-center gap-3 px-3 py-2 text-start text-sm hover:bg-muted"
                  >
                    <MemberAvatar id={m.id} name={m.name} hasPhoto={m.hasPhoto} version={m.photoVersion} className="size-8" />
                    <span className="flex-1">
                      <span className="block font-medium">{m.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        #{m.memberNumber}
                        {m.phone ? <> · <bdi dir="ltr">{m.phone}</bdi></> : null}
                      </span>
                    </span>
                    <span className="text-xs font-medium text-primary">{t("checkin.checkIn")}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : searched && searchable ? (
            <p className="text-sm text-muted-foreground">{t("members.noResults")}</p>
          ) : null}
        </CardContent>
      </Card>

      <div aria-live="assertive">
        {error ? (
          <Card className="h-full border-red-200 bg-red-50">
            <CardContent className="grid h-full place-items-center py-16 text-center">
              <div className="space-y-3">
                <XCircleIcon className="mx-auto size-14 text-red-600" />
                <p className="text-lg font-semibold text-red-900">{error}</p>
              </div>
            </CardContent>
          </Card>
        ) : result ? (
          <Card className={cn("h-full overflow-hidden border-2 p-0", granted ? "border-emerald-500" : "border-red-500")}>
            <div className={cn("flex items-center gap-3 px-6 py-4 text-white", granted ? "bg-emerald-600" : "bg-red-600")}>
              {granted ? <CheckCircle2Icon className="size-8" /> : <XCircleIcon className="size-8" />}
              <div>
                <p className="text-xl font-bold">{granted ? t("checkin.granted") : t("checkin.denied")}</p>
                <p className="text-sm text-white/85">
                  {granted
                    ? result.duplicate
                      ? t("checkin.duplicate")
                      : t("checkin.welcome")
                    : t(`checkin.reasons.${result.reason}`)}
                </p>
              </div>
              {result.duplicate ? <RepeatIcon className="ms-auto size-5 opacity-80" /> : null}
            </div>
            <CardContent className="flex flex-col items-center gap-4 py-8 text-center">
              <MemberAvatar
                id={result.client.id}
                name={result.client.name}
                hasPhoto={result.client.hasPhoto}
                version={result.client.photoVersion}
                className="size-36 rounded-3xl text-4xl ring-4 ring-background"
              />
              <div>
                <p className="text-2xl font-semibold">{result.client.name}</p>
                <p className="text-sm text-muted-foreground">#{result.client.memberNumber}</p>
              </div>
              {result.subscription ? (
                <div className="grid w-full max-w-sm grid-cols-2 gap-3 text-sm">
                  <div className="rounded-lg bg-muted/60 p-3">
                    <p className="text-xs text-muted-foreground">{result.subscription.planName}</p>
                    <p className="font-semibold">
                      {t("checkin.until", { date: f.dateTime(new Date(`${result.subscription.endDate}T12:00:00Z`), { day: "numeric", month: "short" }) })}
                    </p>
                  </div>
                  <div className="rounded-lg bg-muted/60 p-3">
                    <p className="text-xs text-muted-foreground">
                      {result.subscription.sessionsLeft !== null ? t("checkin.sessionsLeft") : t("checkin.daysLeft")}
                    </p>
                    <p className="font-semibold tabular">
                      {result.subscription.sessionsLeft !== null ? result.subscription.sessionsLeft : result.subscription.daysLeft}
                    </p>
                  </div>
                </div>
              ) : null}
              {result.balanceDue > 0 ? (
                <div className="flex items-center gap-2 rounded-lg bg-amber-100 px-4 py-2 text-sm font-medium text-amber-900">
                  <AlertTriangleIcon className="size-4" />
                  {t("checkin.balanceDue", { amount: formatDh(result.balanceDue) })}
                </div>
              ) : null}
              <Link href={`/members/${result.client.id}`} className="text-sm font-medium text-primary hover:underline">
                {t("checkin.openProfile")}
              </Link>
            </CardContent>
          </Card>
        ) : (
          <Card className="h-full border-dashed bg-transparent shadow-none">
            <CardContent className="grid h-full min-h-72 place-items-center text-center text-muted-foreground">
              <div className="space-y-2">
                <p className="font-medium text-foreground">{t("checkin.readyTitle")}</p>
                <p className="max-w-xs text-sm">{t("checkin.readyText")}</p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
