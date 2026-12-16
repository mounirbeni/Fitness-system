import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";

/** Current session (deduplicated per request). */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/** Current user or redirect to sign-in. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session.user as typeof session.user & { platformRole?: string | null; locale?: string | null };
}
