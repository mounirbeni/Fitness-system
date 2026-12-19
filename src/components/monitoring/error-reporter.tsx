"use client";

import { useEffect } from "react";
import { sendClientError } from "@/lib/client-error";

/** Catches uncaught browser errors and unhandled promise rejections on every page. */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (ev: ErrorEvent) => {
      // Resource load errors (img/script) have no `error`; only report real script errors.
      if (!ev.error && !ev.message) return;
      sendClientError(ev.error ?? ev.message, "window");
    };
    const onRejection = (ev: PromiseRejectionEvent) => sendClientError(ev.reason, "promise");
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
