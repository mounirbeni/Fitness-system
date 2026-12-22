import "server-only";
import { sql } from "drizzle-orm";
import type { Tx } from "@/db";

/** Atomically increments and returns a per-gym counter (row-locked by the upsert). */
export async function nextCounter(tx: Tx, gymId: string, key: "member" | "receipt" | `invoice-${number}`): Promise<number> {
  const res = await tx.execute<{ value: number }>(sql`
    INSERT INTO gym_counter (gym_id, key, value) VALUES (${gymId}, ${key}, 1)
    ON CONFLICT (gym_id, key) DO UPDATE SET value = gym_counter.value + 1
    RETURNING value
  `);
  return Number(res.rows[0].value);
}
