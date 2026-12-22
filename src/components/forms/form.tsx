"use client";

import { startTransition, useActionState, useEffect, useRef, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/action";
import { formatDh } from "@/lib/money";
import { safeAction } from "./safe-action";

type FormAction<T> = (prev: ActionResult<T> | null, fd: FormData) => Promise<ActionResult<T>>;

/** Translates an action error into a user-facing message. */
export function useErrorMessage() {
  const t = useTranslations();
  return (res: Extract<ActionResult, { ok: false }>) => {
    const params = { ...(res.params ?? {}) } as Record<string, string | number>;
    if (typeof params.remaining === "number") params.remaining = formatDh(params.remaining);
    return t.has(`errors.${res.error}`) ? t(`errors.${res.error}`, params) : t("errors.internal");
  };
}

/** useActionState + toasts. Calls onSuccess once per successful submission. */
export function useFormAction<T>(
  action: FormAction<T>,
  opts: { onSuccess?: (data: T | undefined) => void; successMessage?: string } = {},
) {
  const [state, formAction, pending] = useActionState<ActionResult<T> | null, FormData>((prev, fd) => safeAction(() => action(prev, fd)), null);
  const errorMessage = useErrorMessage();
  const handled = useRef<ActionResult<T> | null>(null);
  const { onSuccess, successMessage } = opts;

  useEffect(() => {
    if (!state || handled.current === state) return;
    handled.current = state;
    if (state.ok) {
      if (successMessage) toast.success(successMessage);
      onSuccess?.(state.data);
    } else if (state.error !== "validation") {
      toast.error(errorMessage(state));
    }
  }, [state, onSuccess, successMessage, errorMessage]);

  const fieldErrors = state && !state.ok ? (state.fieldErrors ?? {}) : {};

  /**
   * `action` lets React queue a submission made before hydration.
   * Once hydrated, `onSubmit` dispatches manually: React then does NOT reset the
   * form, so a validation error never wipes what the user typed.
   */
  const formProps = {
    action: formAction,
    onSubmit(e: FormEvent<HTMLFormElement>) {
      e.preventDefault();
      if (pending) return;
      const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
      startTransition(() => formAction(fd));
    },
  };
  return { state, formAction, formProps, pending, fieldErrors };
}

export function FieldError({ code }: { code?: string }) {
  const t = useTranslations();
  if (!code) return null;
  return (
    <p className="text-xs font-medium text-destructive">
      {t.has(`validation.${code}`) ? t(`validation.${code}`) : t("validation.invalid")}
    </p>
  );
}

export function Field({
  label,
  name,
  error,
  hint,
  className,
  children,
  ...inputProps
}: {
  label: ReactNode;
  name: string;
  error?: string;
  hint?: ReactNode;
  children?: ReactNode;
} & ComponentProps<typeof Input>) {
  const id = inputProps.id ?? `f-${name}`;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children ?? <Input id={id} name={name} aria-invalid={!!error || undefined} {...inputProps} />}
      {hint && !error ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      <FieldError code={error} />
    </div>
  );
}

export function SubmitButton({ pending, children, className, disabled, ...props }: { pending: boolean } & ComponentProps<typeof Button>) {
  return (
    <Button type="submit" {...props} disabled={pending || disabled} className={cn("h-9", className)}>
      {pending ? <Loader2Icon className="animate-spin" /> : null}
      {children}
    </Button>
  );
}

/** Native select styled like inputs (robust, accessible, works without JS). */
export function NativeSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm shadow-[0_1px_2px_rgb(0_0_0/0.04)] outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}
