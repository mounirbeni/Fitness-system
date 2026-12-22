"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Keeps the day's log current while an access terminal records entries on its own. Pauses in a hidden tab. */
export function LiveRefresh({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
