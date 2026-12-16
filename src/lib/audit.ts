import "server-only";
import { headers } from "next/headers";
import type { DbOrTx } from "@/db";
import { auditLog } from "@/db/schema/app";

export type AuditEntry = {
  gymId: string | null;
  actorId: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  severity?: "info" | "warning" | "critical";
  metadata?: Record<string, unknown>;
};

async function clientIp(): Promise<string | null> {
  try {
    const h = await headers();
    return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  } catch {
    return null;
  }
}

/** Appends to the immutable activity journal. Call inside the same transaction as the change. */
export async function audit(tx: DbOrTx, entry: AuditEntry) {
  await tx.insert(auditLog).values({
    gymId: entry.gymId,
    actorId: entry.actorId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    severity: entry.severity ?? "info",
    metadata: entry.metadata,
    ip: await clientIp(),
  });
}
