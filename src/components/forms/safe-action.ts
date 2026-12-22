import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import type { ActionResult } from "@/lib/action";
import { sendClientError } from "@/lib/client-error";

/**
 * Runs a server action without ever crashing the page: a dropped connection or a
 * new deployment becomes a normal error message, so nothing typed is lost.
 */
export async function safeAction<T>(run: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await run();
  } catch (e) {
    unstable_rethrow(e); // redirects
    if (unstable_isUnrecognizedActionError(e)) return { ok: false, error: "app_updated" };
    if (!(e instanceof TypeError)) sendClientError(e, "promise");
    return { ok: false, error: "network" };
  }
}
