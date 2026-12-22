import "server-only";
import QRCode from "qrcode";
import type { Gym } from "@/lib/context";
import { cardValidity, type CardSub } from "@/lib/member-card";
import type { MemberCardProps } from "@/components/members/member-card";
import { getGymLogoInfo } from "./site";

/** Builds the member card from the member's current subscriptions (so it follows every renewal). */
export async function memberCardProps(
  ctx: { gym: Pick<Gym, "id" | "name" | "cardQr"> },
  member: { firstName: string; lastName: string; memberNumber: number; qrToken: string },
  subs: readonly (CardSub & { planName: string })[],
  today: string,
  /** Where the logo is served from: the default needs a staff session. */
  logoPath = "/api/gym/logo",
): Promise<MemberCardProps> {
  const validity = cardValidity(subs, today);
  const plan = validity.renewedOn ? subs.find((s) => s.status !== "canceled" && s.startDate === validity.renewedOn) : undefined;
  const logo = await getGymLogoInfo(ctx.gym.id);
  const qrSvg = ctx.gym.cardQr
    ? await QRCode.toString(member.qrToken, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#111111", light: "#ffffff" } })
    : null;
  return {
    gymName: ctx.gym.name,
    logoUrl: logo.hasLogo ? `${logoPath}?v=${logo.logoVersion}` : null,
    firstName: member.firstName,
    lastName: member.lastName,
    memberNumber: member.memberNumber,
    planName: plan?.planName ?? null,
    validity,
    qrSvg,
  };
}
