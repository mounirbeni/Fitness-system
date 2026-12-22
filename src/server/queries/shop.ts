import "server-only";
import { and, asc, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { product, productSale } from "@/db/schema/app";
import type { GymContext } from "@/lib/context";
import { addDays, startOfDayUtc } from "@/lib/dates";

export async function listProducts(ctx: GymContext) {
  return db
    .select({ id: product.id, name: product.name, price: product.price, stock: product.stock, active: product.active })
    .from(product)
    .where(eq(product.gymId, ctx.gym.id))
    .orderBy(desc(product.active), asc(product.name));
}
export type ProductRow = Awaited<ReturnType<typeof listProducts>>[number];

/** Latest sales. Like payments, the desk only sees its own. */
export async function listSales(ctx: GymContext) {
  return db
    .select({
      id: productSale.id,
      receiptNumber: productSale.receiptNumber,
      items: productSale.items,
      amount: productSale.amount,
      method: productSale.method,
      createdAt: productSale.createdAt,
      voidedAt: productSale.voidedAt,
      voidReason: productSale.voidReason,
      sellerName: user.name,
      cashClosed: sql<boolean>`EXISTS (SELECT 1 FROM cash_session cs WHERE cs.id = "product_sale"."cash_session_id" AND cs.closed_at IS NOT NULL)`,
    })
    .from(productSale)
    .leftJoin(user, eq(user.id, productSale.receivedBy))
    .where(and(eq(productSale.gymId, ctx.gym.id), ctx.can("payments.readAll") ? undefined : eq(productSale.receivedBy, ctx.user.id)))
    .orderBy(desc(productSale.createdAt))
    .limit(50);
}

/** Total of non-voided shop sales between two calendar dates (inclusive), in centimes. */
export async function shopTotal(ctx: GymContext, r: { from: string; to: string; mineOnly: boolean }): Promise<number> {
  const tz = ctx.gym.timezone;
  const [row] = await db
    .select({ v: sql<string>`coalesce(sum(${productSale.amount}), 0)` })
    .from(productSale)
    .where(
      and(
        eq(productSale.gymId, ctx.gym.id),
        isNull(productSale.voidedAt),
        gte(productSale.createdAt, startOfDayUtc(r.from, tz)),
        lt(productSale.createdAt, startOfDayUtc(addDays(r.to, 1), tz)),
        r.mineOnly ? eq(productSale.receivedBy, ctx.user.id) : undefined,
      ),
    );
  return Number(row.v);
}
