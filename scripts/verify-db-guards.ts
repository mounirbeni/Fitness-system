/**
 * Proves the database-level integrity guards work against real data.
 * Every attempt runs inside a transaction that is rolled back — nothing changes.
 * Usage: npm run db:verify   (needs at least one gym with a payment, e.g. after the E2E run)
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();
import { Pool, neonConfig, type PoolClient } from "@neondatabase/serverless";
import ws from "ws";
import { HttpsProxyAgent } from "https-proxy-agent";

const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
if (proxy) {
  const agent = new HttpsProxyAgent(proxy);
  neonConfig.webSocketConstructor = class extends ws {
    constructor(a: string | URL, p?: string | string[]) {
      super(a, p, { agent });
    }
  } as unknown as typeof WebSocket;
} else {
  neonConfig.webSocketConstructor = ws as unknown as typeof WebSocket;
}

let failures = 0;
async function expectBlocked(c: PoolClient, label: string, sql: string, params: unknown[] = []) {
  await c.query("BEGIN");
  try {
    await c.query(sql, params);
    failures++;
    console.log(`✖ NOT BLOCKED: ${label}`);
  } catch (e) {
    console.log(`✔ blocked: ${label} — ${(e as Error).message.split("\n")[0]}`);
  } finally {
    await c.query("ROLLBACK");
  }
}

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const c = await pool.connect();
  const { rows: pays } = await c.query(`SELECT id, gym_id FROM payment WHERE voided_at IS NULL LIMIT 1`);
  const { rows: gyms } = await c.query(`SELECT id FROM gym ORDER BY created_at LIMIT 2`);
  const { rows: clients } = await c.query(`SELECT id, gym_id FROM client LIMIT 1`);
  if (!pays.length || gyms.length < 2 || !clients.length) {
    console.log("Not enough data (need 2 gyms, a client and a payment). Run the app flow first.");
    process.exit(0);
  }
  const p = pays[0];
  const otherGym = gyms.find((g) => g.id !== clients[0].gym_id)!.id;

  await expectBlocked(c, "delete a payment", `DELETE FROM payment WHERE id = $1`, [p.id]);
  await expectBlocked(c, "edit a payment amount", `UPDATE payment SET amount = 1 WHERE id = $1`, [p.id]);
  await expectBlocked(c, "void without a reason", `UPDATE payment SET voided_at = now(), voided_by = received_by WHERE id = $1`, [p.id]);
  await expectBlocked(c, "edit the audit log", `UPDATE audit_log SET action = 'x' WHERE id = (SELECT id FROM audit_log LIMIT 1)`);
  await expectBlocked(c, "delete the audit log", `DELETE FROM audit_log`);
  await expectBlocked(c, "delete a cash session", `DELETE FROM cash_session WHERE id = (SELECT id FROM cash_session LIMIT 1)`);
  await expectBlocked(c, "edit a closed cash session", `UPDATE cash_session SET counted_cash = 0 WHERE closed_at IS NOT NULL`);
  await expectBlocked(
    c,
    "subscription for another gym's client",
    `INSERT INTO subscription (id, gym_id, client_id, plan_name, start_date, end_date, price, created_by)
     SELECT gen_random_uuid(), $1, $2, 'x', current_date, current_date, 100, received_by FROM payment LIMIT 1`,
    [otherGym, clients[0].id],
  );
  await expectBlocked(
    c,
    "check-in for another gym's client",
    `INSERT INTO attendance (id, gym_id, client_id, granted, method, recorded_by)
     SELECT gen_random_uuid(), $1, $2, true, 'manual', received_by FROM payment LIMIT 1`,
    [otherGym, clients[0].id],
  );
  c.release();
  await pool.end();
  if (failures) {
    console.error(`\n${failures} guard(s) missing!`);
    process.exit(1);
  }
  console.log("\nAll database guards hold.");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
