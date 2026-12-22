"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cashSession, PAYMENT_METHODS, product, productSale, type SaleItem } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { nextCounter } from "@/lib/counters";
import { AppError } from "@/lib/errors";
import { idSchema, money, requiredText } from "@/lib/validation";
import { openCashSessionOf } from "@/server/domain";

function refresh() {
  for (const p of ["/shop", "/cash", "/dashboard", "/expenses", "/payments"]) revalidatePath(p);
}

const productSchema = z.object({
  id: z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(idSchema.optional()),
  name: requiredText(80),
  price: money({ min: 1 }),
  stock: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? Number(v) : undefined))
    .pipe(z.number().int().min(0).max(1_000_000).optional()),
  active: z.string().optional(),
});

export async function saveProductAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(productSchema, formData, async ({ id, ...d }) => {
    const ctx = await requireGym("shop.manage", { write: true });
    const values = { name: d.name, price: d.price, stock: d.stock ?? null, active: !!d.active };
    await db.transaction(async (tx) => {
      const [row] = id
        ? await tx
            .update(product)
            .set(values)
            .where(and(eq(product.id, id), eq(product.gymId, ctx.gym.id)))
            .returning({ id: product.id })
        : await tx
            .insert(product)
            .values({ ...values, gymId: ctx.gym.id })
            .returning({ id: product.id });
      if (!row) throw new AppError("not_found");
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: id ? "product.updated" : "product.created",
        entityType: "product",
        entityId: row.id,
        metadata: { name: d.name, price: d.price, stock: values.stock },
      });
    });
    revalidatePath("/shop");
  });
}

const saleSchema = z.object({
  method: z.enum(PAYMENT_METHODS),
  items: z
    .array(z.object({ productId: idSchema, qty: z.number().int().min(1).max(999) }))
    .min(1)
    .max(50)
    .refine((v) => new Set(v.map((i) => i.productId)).size === v.length),
  /** What the seller saw: a price changed meanwhile must not be charged silently. */
  total: z.number().int().positive(),
});

export async function sellProductsAction(input: z.input<typeof saleSchema>): Promise<ActionResult<{ receiptNumber: number }>> {
  return runAction(saleSchema, input, async (d) => {
    const ctx = await requireGym("shop.sell", { write: true });
    const receiptNumber = await db.transaction(async (tx) => {
      let cashSessionId: string | null = null;
      if (d.method === "cash") {
        const s = await openCashSessionOf(tx, ctx.gym.id, ctx.user.id);
        if (!s) throw new AppError("cash_closed");
        cashSessionId = s.id;
      }
      // Locked in a fixed order, so two sales at once can't block each other or oversell.
      const products = await tx
        .select()
        .from(product)
        .where(and(eq(product.gymId, ctx.gym.id), inArray(product.id, d.items.map((i) => i.productId))))
        .orderBy(product.id)
        .for("update");
      const items: SaleItem[] = d.items.map((i) => {
        const p = products.find((x) => x.id === i.productId);
        if (!p || !p.active) throw new AppError("product_unavailable");
        if (p.stock !== null && p.stock < i.qty) throw new AppError("out_of_stock", { name: p.name, stock: p.stock });
        return { productId: p.id, name: p.name, price: p.price, qty: i.qty };
      });
      const amount = items.reduce((a, i) => a + i.price * i.qty, 0);
      if (amount !== d.total) throw new AppError("app_updated");
      for (const i of items) {
        await tx
          .update(product)
          .set({ stock: sql`${product.stock} - ${i.qty}` })
          .where(and(eq(product.id, i.productId), sql`${product.stock} IS NOT NULL`));
      }
      const receipt = await nextCounter(tx, ctx.gym.id, "receipt");
      const [row] = await tx
        .insert(productSale)
        .values({ gymId: ctx.gym.id, receiptNumber: receipt, items, amount, method: d.method, cashSessionId, receivedBy: ctx.user.id })
        .returning({ id: productSale.id });
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "shop.sold",
        entityType: "product_sale",
        entityId: row.id,
        metadata: { amount, method: d.method, receiptNumber: receipt },
      });
      return receipt;
    });
    refresh();
    return { receiptNumber };
  });
}

/** Same rules as payments: a reason is required and a counted register is never changed. */
export async function voidSaleAction(input: { id: string; reason: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema, reason: requiredText(300) }), input, async (d) => {
    const ctx = await requireGym("payments.void", { write: true });
    await db.transaction(async (tx) => {
      const [s] = await tx
        .select()
        .from(productSale)
        .where(and(eq(productSale.id, d.id), eq(productSale.gymId, ctx.gym.id)))
        .for("update");
      if (!s) throw new AppError("not_found");
      if (s.voidedAt) throw new AppError("payment_already_voided");
      if (s.cashSessionId) {
        const [c] = await tx.select({ closedAt: cashSession.closedAt }).from(cashSession).where(eq(cashSession.id, s.cashSessionId)).for("update");
        if (c?.closedAt) throw new AppError("payment_in_closed_register");
      }
      await tx.update(productSale).set({ voidedAt: new Date(), voidedBy: ctx.user.id, voidReason: d.reason }).where(eq(productSale.id, s.id));
      for (const i of [...s.items].sort((a, b) => (a.productId < b.productId ? -1 : 1))) {
        await tx
          .update(product)
          .set({ stock: sql`${product.stock} + ${i.qty}` })
          .where(and(eq(product.id, i.productId), eq(product.gymId, ctx.gym.id), sql`${product.stock} IS NOT NULL`));
      }
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "shop.voided",
        entityType: "product_sale",
        entityId: s.id,
        severity: "critical",
        metadata: { amount: s.amount, receiptNumber: s.receiptNumber, reason: d.reason },
      });
    });
    refresh();
  });
}
