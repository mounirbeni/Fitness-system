import "server-only";
import { notFound } from "next/navigation";
import { requireUser } from "./session";

/** Platform operators only. Everyone else gets a 404 (no hint the page exists). */
export async function requirePlatformAdmin() {
  const user = await requireUser();
  if (user.platformRole !== "admin") notFound();
  return user;
}
