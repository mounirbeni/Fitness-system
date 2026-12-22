import "server-only";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

/**
 * Database client.
 *
 * Uses the Neon serverless driver over WebSockets so we get real interactive
 * transactions (required for money operations). When an HTTPS proxy is present
 * (local sandboxes / corporate networks) the WebSocket is tunneled through it.
 */
function configureWebSocket() {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  if (proxy) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { HttpsProxyAgent } = require("https-proxy-agent") as typeof import("https-proxy-agent");
    const agent = new HttpsProxyAgent(proxy);
    neonConfig.webSocketConstructor = class extends ws {
      constructor(address: string | URL, protocols?: string | string[]) {
        super(address, protocols, { agent });
      }
    } as unknown as typeof WebSocket;
  } else {
    neonConfig.webSocketConstructor = ws as unknown as typeof WebSocket;
  }
}

function createDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  configureWebSocket();
  const pool = new Pool({ connectionString: url, max: 10 });
  return drizzle({ client: pool, schema, casing: "snake_case" });
}

type Db = ReturnType<typeof createDb>;
const globalForDb = globalThis as unknown as { __db?: Db };

export const db: Db = globalForDb.__db ?? createDb();
// One pool per server process, even when several bundles include this module.
globalForDb.__db = db;

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;
