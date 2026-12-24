import { parseZkAttlog, parseZkEvents, parseZkResults, zkAccProtocol } from "@/lib/devices";
import { reportRequestError } from "@/lib/error-report";
import { sha256 } from "@/lib/tokens";
import { accessCommands, learnProtocol, recordResults } from "@/server/device-access";
import { findDevice, recordDeviceEntry } from "@/server/devices";

/**
 * ZKTeco "push" (ADMS) protocol. The paths are fixed in the terminals' firmware:
 *   GET  /iclock/cdata?SN=…            settings at start-up
 *   POST /iclock/cdata?SN=…&table=…    attendance logs
 *   GET  /iclock/getrequest?SN=…       asks for commands (membership dates, if the gym turned that on)
 *   POST /iclock/devicecmd?SN=…        command results
 * Access-control terminals (DeviceType=acc) add a registration and name their tables differently:
 *   POST /iclock/registry?SN=…         wants a registration code, always the same for a terminal
 *   GET  /iclock/push?SN=…             settings
 *   POST /iclock/cdata?table=rtlog     live events; table=tabledata&tablename=transaction: stored ones
 */
const text = (body: string, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/plain" } });

const MAX_BODY = 1_000_000;

/** Only attendance logs are requested: users, photos, faces and fingerprints stay in the terminal. */
const settings = (serial: string) =>
  [
    `GET OPTION FROM: ${serial}`,
    "ATTLOGStamp=None",
    "OPERLOGStamp=9999",
    "ATTPHOTOStamp=9999",
    "ErrorDelay=60",
    "Delay=60",
    "TransTimes=00:00;14:05",
    "TransInterval=1",
    "TransFlag=TransData AttLog",
    "Realtime=1",
    "Encrypt=None",
    "",
  ].join("\n");

const accessSettings = (serial: string) =>
  [
    "ServerVersion=3.1.2",
    "ServerName=MBNFit",
    "PushVersion=3.1.2",
    "ErrorDelay=60",
    "RequestDelay=30",
    "TransTimes=00:00;14:05",
    "TransInterval=1",
    "TransTables=Transaction",
    "Realtime=1",
    `SessionID=${sha256(`zk-session:${serial}`).slice(0, 32)}`,
    "TimeoutSec=10",
    "",
  ].join("\n");

async function handle(req: Request, path: string[]) {
  const url = new URL(req.url);
  const serial = (url.searchParams.get("SN") ?? "").trim();
  if (!/^[\w-]{4,40}$/.test(serial)) return text("ERROR", 400);
  const found = await findDevice({ serial });
  if (!found) return text("ERROR", 403);

  const command = path.join("/").replace(/\.aspx$/, "");
  const tooBig = Number(req.headers.get("content-length") ?? 0) > MAX_BODY;
  if (command === "registry") {
    if (!tooBig) await learnProtocol(found, zkAccProtocol(await req.text()));
    return text(`RegistryCode=${sha256(`zk-registry:${serial}`).slice(0, 32)}`);
  }
  if (command === "push") return text(accessSettings(serial));
  if (command === "getrequest") return text((await accessCommands(found)).join("\n") || "OK");
  if (command === "devicecmd") {
    if (tooBig) return text("ERROR", 413);
    await recordResults(found, parseZkResults(await req.text()));
    return text("OK");
  }
  if (command !== "cdata") return text("OK");
  if (req.method === "GET") {
    // "OK" sends an access-control terminal on to its registration.
    if (url.searchParams.get("DeviceType")?.toLowerCase() === "acc") return text("OK");
    await learnProtocol(found, "att");
    return text(settings(serial));
  }
  const table = url.searchParams.get("table")?.toLowerCase();
  const tableName = url.searchParams.get("tablename")?.toLowerCase() ?? "";
  const stored = table === "tabledata" && tableName === "transaction";
  if (table === "tabledata" && !stored) return text(/^\w{1,30}$/.test(tableName) ? `${tableName}=${url.searchParams.get("count")?.match(/^\d{1,6}$/)?.[0] ?? 0}` : "OK");
  if (table !== "attlog" && table !== "rtlog" && !stored) return text("OK");
  // Refused, not acknowledged: the terminal keeps the logs and sends them again once the gym is active.
  if (!found.writable) return text("ERROR", 403);
  if (tooBig) return text("ERROR", 413);

  const body = await req.text();
  const entries = (table === "attlog" ? parseZkAttlog : parseZkEvents)(body, found.gym.timezone);
  for (const e of entries) await recordDeviceEntry(found, e);
  if (stored) return text(`transaction=${body.split(/\r?\n/).filter((l) => l.trim()).length}`);
  return text(table === "rtlog" ? "OK" : `OK: ${entries.length}`);
}

async function guarded(req: Request, ctx: RouteContext<"/iclock/[...path]">) {
  try {
    return await handle(req, (await ctx.params).path);
  } catch (e) {
    await reportRequestError(e, { source: "api" });
    return text("ERROR", 500);
  }
}

export { guarded as GET, guarded as POST };
