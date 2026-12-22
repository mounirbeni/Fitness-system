"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { expense } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { EXPENSE_CATEGORIES } from "@/lib/expenses";
import { idSchema, isoDate, money, optionalText } from "@/lib/validation";

const schema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  amount: money({ min: 1 }),
  spentOn: isoDate,
  note: optionalText(300),
});

export async function addExpenseAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(schema, formData, async (d) => {
    const ctx = await requireGym("expenses.manage", { write: true });
    if (d.spentOn > todayIn(ctx.gym.timezone)) throw new AppError("date_in_future");
    await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(expense)
        .values({ ...d, gymId: ctx.gym.id, createdBy: ctx.user.id })
        .returning({ id: expense.id });
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "expense.recorded",
        entityType: "expense",
        entityId: row.id,
        metadata: { amount: d.amount, category: d.category },
      });
    });
    revalidatePath("/expenses");
  });
}

/** Like payments, expenses are voided, never deleted. */
export async function voidExpenseAction(input: { id: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema }), input, async (d) => {
    const ctx = await requireGym("expenses.manage", { write: true });
    await db.transaction(async (tx) => {
      const [row] = await tx
        .update(expense)
        .set({ voidedAt: new Date() })
        .where(and(eq(expense.id, d.id), eq(expense.gymId, ctx.gym.id), isNull(expense.voidedAt)))
        .returning({ amount: expense.amount, category: expense.category });
      if (!row) throw new AppError("not_found");
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "expense.voided",
        entityType: "expense",
        entityId: d.id,
        severity: "warning",
        metadata: { amount: row.amount, category: row.category },
      });
    });
    revalidatePath("/expenses");
  });
}
