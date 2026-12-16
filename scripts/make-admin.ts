/**
 * Grants platform-admin rights to an existing account.
 * Usage: npm run make-admin -- someone@example.com
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();
import { neon } from "@neondatabase/serverless";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error("Usage: npm run make-admin -- <email>");
  const sql = neon(process.env.DATABASE_URL!);
  const rows = await sql`UPDATE "user" SET platform_role = 'admin' WHERE lower(email) = ${email} RETURNING id`;
  if (!rows.length) throw new Error(`No account found for ${email}. Sign up first.`);
  console.log(`✔ ${email} is now a platform admin.`);
}
main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
