import { getTranslations } from "next-intl/server";
import { isActivity } from "@/lib/activities";
import { todayIn } from "@/lib/dates";
import { csvExport } from "@/server/export";
import { listClients } from "@/server/queries";

export async function GET(req: Request) {
  const t = await getTranslations();
  const p = new URL(req.url).searchParams;
  const activity = p.get("activity") ?? "";
  return csvExport("members", async (ctx) => {
    const tz = ctx.gym.timezone;
    const { rows } = await listClients(ctx, { q: p.get("q") ?? "", filter: p.get("filter") ?? "", activity: isActivity(activity) ? activity : null, all: true });
    return {
      name: `${ctx.gym.slug}-members-${todayIn(tz)}`,
      header: [
        t("members.memberNo"),
        t("members.firstName"),
        t("members.lastName"),
        t("common.phone"),
        t("members.status"),
        t("members.plan"),
        t("auditKeys.endDate"),
        `${t("members.balance")} (DH)`,
        t("members.lastVisit"),
        t("members.joined"),
      ],
      rows: rows.map((r) => [
        r.memberNumber,
        r.firstName,
        r.lastName,
        r.phone,
        t(`status.${r.status}`),
        r.planName,
        r.endDate,
        r.balance / 100,
        r.lastVisit ? todayIn(tz, r.lastVisit) : null,
        todayIn(tz, r.createdAt),
      ]),
    };
  });
}
