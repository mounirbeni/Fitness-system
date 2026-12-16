import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getGymContext } from "@/lib/context";
import { MemberCard } from "@/components/members/member-card";
import { getClientDetail } from "@/server/queries";
import { memberCardProps } from "@/server/queries/member-card";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Printable member card (CR80: 85.6 × 54 mm), rebuilt from the current subscription on every print. */
export default async function MemberCardPage({ params }: PageProps<"/print/card/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const ctx = await getGymContext();
  const detail = await getClientDetail(ctx, id);
  if (!detail) notFound();
  const t = await getTranslations();
  const card = await memberCardProps(ctx, detail.client, detail.subscriptions, detail.today);
  return (
    <div className="mx-auto w-[85.6mm]">
      <MemberCard {...card} />
      <p className="mt-4 text-center text-xs text-muted-foreground print:hidden">{t(ctx.gym.cardQr ? "members.cardHint" : "members.cardHintNoQr")}</p>
    </div>
  );
}
