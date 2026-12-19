"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { db } from "@/db";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { appUrl } from "@/lib/auth";
import { fetchLinkedSubscription, syncGymBilling } from "@/lib/billing";
import { subscriptionStartTime } from "@/lib/billing-state";
import { requireGym } from "@/lib/context";
import { AppError } from "@/lib/errors";
import { cancelSubscription, createSubscription, PayPalError, paypalEnabled } from "@/lib/paypal";
import { reportRequestError } from "@/lib/error-report";

/** PayPal outages surface as a friendly, retryable error. */
async function paypal<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof PayPalError) {
      await reportRequestError(e, { source: "billing", level: "warning", context: { paypalStatus: e.status, issue: e.issue } });
      throw new AppError("paypal_unavailable");
    }
    throw e;
  }
}

/**
 * Creates a PayPal subscription for the active gym and returns the PayPal
 * approval URL. Works in read-only mode on purpose: that is when owners pay.
 */
export async function startCheckoutAction(): Promise<ActionResult<{ url: string }>> {
  return runAction(z.object({}), {}, async () => {
    const ctx = await requireGym("billing.manage");
    if (!paypalEnabled()) throw new AppError("billing_unavailable");
    const g = ctx.gym;
    if (g.billingStatus === "suspended") throw new AppError("billing_suspended");

    if (g.paypalSubscriptionId) {
      const current = await paypal(() => fetchLinkedSubscription(g.id, g.paypalSubscriptionId!, "owner", ctx.user.id));
      if (current && (current.status === "ACTIVE" || current.status === "APPROVED")) throw new AppError("already_subscribed");
    }

    const startTime = subscriptionStartTime(g);
    const locale = await getLocale();
    const { id, approveUrl } = await paypal(() =>
      createSubscription({
        gymId: g.id,
        startTime,
        returnUrl: `${appUrl}/api/paypal/return`,
        cancelUrl: `${appUrl}/billing?paypal=canceled`,
        locale,
        email: ctx.user.email,
      }),
    );
    await audit(db, {
      gymId: g.id,
      actorId: ctx.user.id,
      action: "billing.checkout_started",
      entityType: "gym",
      entityId: g.id,
      metadata: { subscriptionId: id, startsAt: startTime?.toISOString() ?? null, locale },
    });
    return { url: approveUrl };
  });
}

/** Stops future renewals. Paid days (and remaining trial days) stay usable. */
export async function cancelSubscriptionAction(input: { reason?: string }): Promise<ActionResult> {
  return runAction(z.object({ reason: z.string().trim().max(120).optional() }), input, async (d) => {
    const ctx = await requireGym("billing.manage");
    const id = ctx.gym.paypalSubscriptionId;
    if (!id || !paypalEnabled()) throw new AppError("not_found");
    await paypal(() => cancelSubscription(id, d.reason || "Cancelled by the gym owner"));
    await audit(db, {
      gymId: ctx.gym.id,
      actorId: ctx.user.id,
      action: "billing.cancel_requested",
      entityType: "gym",
      entityId: ctx.gym.id,
      severity: "warning",
      metadata: { subscriptionId: id, reason: d.reason ?? null },
    });
    await paypal(() => syncGymBilling(ctx.gym.id, "owner", ctx.user.id));
    revalidatePath("/", "layout");
  });
}

/** Re-reads the subscription from PayPal (e.g. after updating a card). */
export async function refreshBillingAction(): Promise<ActionResult> {
  return runAction(z.object({}), {}, async () => {
    const ctx = await requireGym("billing.manage");
    if (!paypalEnabled()) throw new AppError("billing_unavailable");
    await paypal(() => syncGymBilling(ctx.gym.id, "owner", ctx.user.id));
    revalidatePath("/", "layout");
  });
}
