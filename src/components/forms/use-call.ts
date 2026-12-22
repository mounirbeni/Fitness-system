"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action";
import { useErrorMessage } from "./form";
import { safeAction } from "./safe-action";

/** For actions called imperatively (buttons). Shows toasts; returns the result. */
export function useCall() {
  const [pending, start] = useTransition();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const errorMessage = useErrorMessage();

  function call<T>(fn: () => Promise<ActionResult<T>>, opts: { success?: string; key?: string; onSuccess?: (d?: T) => void } = {}) {
    setBusyKey(opts.key ?? "default");
    start(async () => {
      try {
        const res = await safeAction(fn);
        if (res.ok) {
          if (opts.success) toast.success(opts.success);
          opts.onSuccess?.(res.data);
        } else {
          toast.error(errorMessage(res));
        }
      } finally {
        setBusyKey(null);
      }
    });
  }
  return { call, pending, busyKey };
}
