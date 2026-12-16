import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import QRCode from "qrcode";
import { db } from "@/db";
import { client } from "@/db/schema/app";
import { getGymContext } from "@/lib/context";
import { LogoMark } from "@/components/brand/logo";
import { MemberAvatar } from "@/components/app/member-avatar";
import { sql } from "drizzle-orm";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Printable member card (CR80 credit-card ratio) with the check-in QR code. */
export default async function MemberCardPage({ params }: PageProps<"/print/card/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const ctx = await getGymContext();
  const [c] = await db
    .select({
      id: client.id,
      firstName: client.firstName,
      lastName: client.lastName,
      memberNumber: client.memberNumber,
      qrToken: client.qrToken,
      hasPhoto: sql<boolean>`${client.photo} IS NOT NULL`,
      photoUpdatedAt: client.photoUpdatedAt,
    })
    .from(client)
    .where(and(eq(client.id, id), eq(client.gymId, ctx.gym.id)));
  if (!c) notFound();
  const t = await getTranslations();
  const svg = await QRCode.toString(c.qrToken, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0b3d30", light: "#ffffff" } });
  const name = `${c.firstName} ${c.lastName}`;
  return (
    <div className="mx-auto w-[85.6mm]">
      <div className="relative flex aspect-[85.6/54] overflow-hidden rounded-[3mm] bg-sidebar text-white shadow-xl print:shadow-none">
        <div aria-hidden className="zellige absolute inset-0 opacity-[0.08]" />
        <div className="relative flex flex-1 flex-col justify-between p-[4mm]">
          <div className="flex items-center gap-1.5">
            <LogoMark className="size-5" />
            <span className="truncate text-[10px] font-semibold uppercase tracking-wider">{ctx.gym.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <MemberAvatar id={c.id} name={name} hasPhoto={c.hasPhoto} version={c.photoUpdatedAt?.getTime()} className="size-11 rounded-lg ring-2 ring-white/20" />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold leading-tight">{name}</p>
              <p className="text-[10px] text-white/70">
                {t("members.memberNo")} {String(c.memberNumber).padStart(4, "0")}
              </p>
            </div>
          </div>
        </div>
        <div className="relative m-[3mm] grid w-[26mm] place-items-center self-center rounded-[2mm] bg-white p-[1.5mm]" dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      <p className="mt-4 text-center text-xs text-muted-foreground print:hidden">{t("members.cardHint")}</p>
    </div>
  );
}
