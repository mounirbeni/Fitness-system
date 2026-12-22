"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { QUOTE_SIZES, quoteRequest } from "@/db/schema/support";
import { runAction, type ActionResult } from "@/lib/action";
import { AppError } from "@/lib/errors";
import { hitRateLimit, requestIp } from "@/lib/rate-limit";
import { requireUser } from "@/lib/session";
import { idSchema, optionalPhone, optionalText, requiredText } from "@/lib/validation";

const schema = z.object({
  name: requiredText(80),
  gymName: requiredText(80),
  phone: optionalPhone.refine((v) => v !== undefined, { message: "v:required" }).transform((v) => v as string),
  size: z.enum(QUOTE_SIZES),
  message: optionalText(1000),
});

/** Public form: no account needed. */
export async function requestQuoteAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  // Hidden field that only bots fill in: pretend it worked.
  if (formData.get("website")) return { ok: true };
  return runAction(schema, formData, async (d) => {
    await hitRateLimit("quote", await requestIp(), { max: 5, windowSec: 3600 });
    await db.insert(quoteRequest).values(d);
  });
}

export async function setQuoteHandledAction(input: { id: string; handled: boolean }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema, handled: z.boolean() }), input, async (d) => {
    const user = await requireUser();
    if (user.platformRole !== "admin") throw new AppError("forbidden");
    await db
      .update(quoteRequest)
      .set({ handledAt: d.handled ? new Date() : null })
      .where(eq(quoteRequest.id, d.id));
    revalidatePath("/admin/quotes");
  });
}
