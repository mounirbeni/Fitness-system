"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { client, invoice, payment, subscription } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { nextCounter } from "@/lib/counters";
import { todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { idSchema, optionalText, requiredText } from "@/lib/validation";

const schema = z.object({
  paymentId: idSchema,
  buyerName: requiredText(120),
  buyerAddress: optionalText(200),
  buyerIce: optionalText(20)
    .transform((v) => v?.replace(/\s/g, ""))
    .refine((v) => v === undefined || /^\d{15}$/.test(v), { message: "v:ice" }),
});

/** Issues the invoice of a payment. Numbered without gaps per year, then never changed. */
export async function createInvoiceAction(_: ActionResult<{ id: string }> | null, formData: FormData): Promise<ActionResult<{ id: string }>> {
  return runAction(schema, formData, async (d) => {
    const ctx = await requireGym("payments.create", { write: true });
    const g = ctx.gym;
    if (!g.ice) throw new AppError("invoice_info_missing");
    const out = await db.transaction(async (tx) => {
      const [p] = await tx
        .select()
        .from(payment)
        .where(and(eq(payment.id, d.paymentId), eq(payment.gymId, g.id)))
        .for("update");
      // Same rule as the payments page: the desk only sees what it collected.
      if (!p || (!ctx.can("payments.readAll") && p.receivedBy !== ctx.user.id)) throw new AppError("not_found");
      if (p.voidedAt) throw new AppError("payment_already_voided");
      const [done] = await tx.select({ id: invoice.id }).from(invoice).where(eq(invoice.paymentId, p.id));
      if (done) return done;
      const [sub] = p.subscriptionId ? await tx.select().from(subscription).where(eq(subscription.id, p.subscriptionId)) : [];
      const [c] = await tx.select({ phone: client.phone }).from(client).where(eq(client.id, p.clientId));
      const issuedOn = todayIn(g.timezone);
      const year = Number(issuedOn.slice(0, 4));
      const number = await nextCounter(tx, g.id, `invoice-${year}`);
      const [row] = await tx
        .insert(invoice)
        .values({
          gymId: g.id,
          paymentId: p.id,
          year,
          number,
          issuedOn,
          seller: { name: g.legalName ?? g.name, address: [g.address, g.city].filter(Boolean).join(", ") || null, ice: g.ice, taxId: g.taxId, tradeRegister: g.tradeRegister, phone: g.phone },
          buyer: { name: d.buyerName, address: d.buyerAddress ?? null, ice: d.buyerIce ?? null, phone: c?.phone ?? null },
          label: sub?.planName ?? p.note ?? "",
          periodStart: sub?.startDate,
          periodEnd: sub?.endDate,
          amount: p.amount,
          vatRate: g.vatRate,
          createdBy: ctx.user.id,
        })
        .returning({ id: invoice.id });
      await audit(tx, { gymId: g.id, actorId: ctx.user.id, action: "invoice.issued", entityType: "invoice", entityId: row.id, metadata: { number: `${year}-${number}`, amount: p.amount } });
      return row;
    });
    revalidatePath("/payments");
    return out;
  });
}
