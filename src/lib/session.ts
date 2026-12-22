import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";

/** Current session (deduplicated per request). */
export const getSession = cache(async () => {
  // `headers()` keeps the cookies the request came with; `cookies()` also has the ones an
  // action just set (changing the password issues a new session, then re-renders the page).
  const h = new Headers(await headers());
  h.set("cookie", (await cookies()).toString());
  return auth.api.getSession({ headers: h });
});

/** Current user or redirect to sign-in. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session.user as typeof session.user & { platformRole?: string | null; locale?: string | null };
}
