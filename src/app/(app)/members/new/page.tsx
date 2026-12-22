import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/page-header";
import { NewMemberForm } from "@/components/members/new-member-form";
import { requirePagePermission } from "@/lib/context";
import { todayIn } from "@/lib/dates";
import { idSchema } from "@/lib/validation";
import { getLead } from "@/server/queries/leads";
import { listPlans } from "@/server/queries";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("members.new") };
}

export default async function NewMemberPage({ searchParams }: PageProps<"/members/new">) {
  const ctx = await requirePagePermission("clients.write");
  const t = await getTranslations();
  const { lead: leadId } = await searchParams;
  const [plans, found] = await Promise.all([
    listPlans(ctx, { activeOnly: true }),
    typeof leadId === "string" && idSchema.safeParse(leadId).success && ctx.can("leads.manage") ? getLead(ctx, leadId) : null,
  ]);
  // "Sara El Idrissi" → first name, then the rest.
  const [first = "", ...rest] = found?.name.trim().split(/\s+/) ?? [];
  const lead =
    found && !found.clientId
      ? { id: found.id, planId: found.planId, defaults: { firstName: first, lastName: rest.join(" "), phone: found.phone, notes: found.notes } }
      : undefined;
  return (
    <div>
      <PageHeader title={t("members.new")} description={t("members.newDesc")} />
      <NewMemberForm
        plans={plans}
        lead={lead}
        today={todayIn(ctx.gym.timezone)}
        canSell={ctx.can("subscriptions.sell")}
        canDiscount={ctx.can("subscriptions.manage")}
      />
    </div>
  );
}
