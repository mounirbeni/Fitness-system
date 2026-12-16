import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/page-header";
import { NewMemberForm } from "@/components/members/new-member-form";
import { requirePagePermission } from "@/lib/context";
import { todayIn } from "@/lib/dates";
import { listPlans } from "@/server/queries";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("members.new") };
}

export default async function NewMemberPage() {
  const ctx = await requirePagePermission("clients.write");
  const t = await getTranslations();
  const plans = await listPlans(ctx, { activeOnly: true });
  return (
    <div>
      <PageHeader title={t("members.new")} description={t("members.newDesc")} />
      <NewMemberForm
        plans={plans}
        today={todayIn(ctx.gym.timezone)}
        canSell={ctx.can("subscriptions.sell")}
        canDiscount={ctx.can("subscriptions.manage")}
      />
    </div>
  );
}
