import { parseZkAttlog } from "@/lib/devices";
import { reportRequestError } from "@/lib/error-report";
import { findDevice, recordDeviceEntry } from "@/server/devices";

/**
 * ZKTeco "push" (ADMS) protocol. The paths are fixed in the terminals' firmware:
 *   GET  /iclock/cdata?SN=…            settings at start-up
 *   POST /iclock/cdata?SN=…&table=…    attendance logs
 *   GET  /iclock/getrequest?SN=…       asks for commands (we have none)
 *   POST /iclock/devicecmd?SN=…        command results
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

async function handle(req: Request, path: string[]) {
  const url = new URL(req.url);
  const serial = (url.searchParams.get("SN") ?? "").trim();
  if (!/^[\w-]{4,40}$/.test(serial)) return text("ERROR", 400);
  const found = await findDevice({ serial });
  if (!found) return text("ERROR", 403);

  const command = path.join("/").replace(/\.aspx$/, "");
  if (command !== "cdata") return text("OK");
  if (req.method === "GET") return text(settings(serial));
  if (url.searchParams.get("table")?.toUpperCase() !== "ATTLOG") return text("OK");
  // Refused, not acknowledged: the terminal keeps the logs and sends them again once the gym is active.
  if (!found.writable) return text("ERROR", 403);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return text("ERROR", 413);

  const entries = parseZkAttlog(await req.text(), found.gym.timezone);
  for (const e of entries) await recordDeviceEntry(found, e);
  return text(`OK: ${entries.length}`);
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
