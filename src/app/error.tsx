"use client";

import { ErrorScreen } from "@/components/monitoring/error-screen";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} />;
}
