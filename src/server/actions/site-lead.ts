"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { gym, lead } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { AppError } from "@/lib/errors";
import { hitRateLimit, requestIp } from "@/lib/rate-limit";
import { SLUG_RE } from "@/lib/site";
import { idSchema, optionalPhone, requiredText } from "@/lib/validation";
import { getPublicSite } from "../queries/site";

const schema = z.object({
  slug: z.string().max(60).regex(SLUG_RE),
  name: requiredText(80),
  phone: optionalPhone.refine((v) => v !== undefined, { message: "v:required" }),
  planId: z.union([idSchema, z.literal("")]).optional(),
  /** Hidden from people; only bots fill it in. */
  website: z.string().max(200).optional(),
});

/** Public form of a premium gym's page: leaves a name and number in the gym's prospects. */
export async function requestCallbackAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(schema, formData, async (d) => {
    if (d.website) return;
    await hitRateLimit("site-lead", await requestIp(), { max: 5, windowSec: 3600 });
    const site = await getPublicSite(d.slug);
    if (!site?.premium) throw new AppError("not_found");
    await hitRateLimit("site-lead-gym", site.id, { max: 200, windowSec: 86_400 });
    const planId = d.planId ? site.plans.find((p) => p.id === d.planId)?.id : undefined;
    const phone = d.phone as string;
    await db.transaction(async (tx) => {
      // One request at a time per gym, so sending twice never makes two prospects.
      await tx.select({ id: gym.id }).from(gym).where(eq(gym.id, site.id)).for("update");
      const [open] = await tx
        .select({ id: lead.id })
        .from(lead)
        .where(and(eq(lead.gymId, site.id), eq(lead.source, "site"), eq(lead.phone, phone), inArray(lead.status, ["new", "contacted", "trial"])));
      if (!open) await tx.insert(lead).values({ gymId: site.id, source: "site", name: d.name, phone, planId: planId ?? null });
      else if (planId) await tx.update(lead).set({ planId }).where(eq(lead.id, open.id));
    });
    revalidatePath("/prospects");
  });
}
