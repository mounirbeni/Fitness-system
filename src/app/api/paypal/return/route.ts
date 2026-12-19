import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { applySubscription } from "@/lib/billing";
import { getGymContext } from "@/lib/context";
import { getSubscription, isSubscriptionId, paypalEnabled } from "@/lib/paypal";
import { reportError } from "@/lib/error-report";

export const dynamic = "force-dynamic";

/**
 * PayPal sends the owner back here after approving. The subscription id in the
 * URL is only a hint: its state is read from PayPal and must belong to the
 * signed-in owner's gym (custom_id) before anything is recorded.
 */
export async function GET(req: NextRequest) {
  const ctx = await getGymContext();
  if (!ctx.can("billing.manage")) redirect("/dashboard");
  const id = req.nextUrl.searchParams.get("subscription_id");
  if (!paypalEnabled() || !isSubscriptionId(id)) redirect("/billing?paypal=error");

  let outcome: "success" | "pending" | "error" = "error";
  try {
    const sub = await getSubscription(id);
    const r = await applySubscription(sub, { source: "return", actorId: ctx.user.id, expectGymId: ctx.gym.id });
    if (r.ok) outcome = sub.status === "ACTIVE" ? "success" : "pending";
    else if (r.reason === "duplicate") outcome = "success"; // the existing subscription stays
  } catch (e) {
    await reportError(e, { source: "billing", url: "/api/paypal/return", method: "GET", userId: ctx.user.id, gymId: ctx.gym.id, context: { step: "paypal_return" } });
  }
  redirect(`/billing?paypal=${outcome}`);
}
