import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { isAppError } from "./errors";
import { reportRequestError } from "./error-report";

export type ActionResult<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; error: string; params?: Record<string, string | number>; fieldErrors?: Record<string, string> };

/** Maps a zod issue to a translation key under `validation.*`. */
function issueCode(issue: z.core.$ZodIssue): string {
  if (issue.message && issue.message.startsWith("v:")) return issue.message.slice(2);
  switch (issue.code) {
    case "too_small":
      return issue.minimum === 1 && issue.origin === "string" ? "required" : "too_small";
    case "too_big":
      return "too_big";
    case "invalid_format":
      return issue.format === "email" ? "email" : "invalid";
    default:
      return "invalid";
  }
}

export function formDataToObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    out[k] = typeof v === "string" ? v : v;
  }
  return out;
}

/**
 * Runs a server action body with uniform validation + error handling.
 * Internal errors are logged server-side and returned as a generic code.
 */
export async function runAction<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  handler: (data: z.infer<S>) => Promise<T>,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input instanceof FormData ? formDataToObject(input) : input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "_";
      if (!fieldErrors[key]) fieldErrors[key] = issueCode(issue);
    }
    return { ok: false, error: "validation", fieldErrors };
  }
  try {
    const data = await handler(parsed.data);
    return { ok: true, data };
  } catch (e) {
    unstable_rethrow(e);
    if (isAppError(e)) return { ok: false, error: e.code, params: e.params };
    await reportRequestError(e, { source: "action" });
    return { ok: false, error: "internal" };
  }
}
