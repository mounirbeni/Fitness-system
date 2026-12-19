"use client";

import { ErrorScreen } from "@/components/monitoring/error-screen";

/** Keeps the sidebar and header when a page of the app fails. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} homeHref="/dashboard" />;
}
