import "server-only";
import { cache } from "react";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { client, gym, subscription } from "@/db/schema/app";
import { diffDays, todayIn } from "@/lib/dates";
import { memberCardProps } from "./member-card";

const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

/** The member behind a card link. The link is as secret as the QR code it shows, and dies with it. */
export const getCardMember = cache(async (token: string) => {
  if (!TOKEN.test(token)) return null;
  const [row] = await db
    .select({
      id: client.id,
      firstName: client.firstName,
      lastName: client.lastName,
      memberNumber: client.memberNumber,
      qrToken: client.qrToken,
      gym: { id: gym.id, name: gym.name, cardQr: gym.cardQr, timezone: gym.timezone, theme: gym.theme, brand: gym.brand },
    })
    .from(client)
    .innerJoin(gym, eq(gym.id, client.gymId))
    .where(and(eq(client.qrToken, token), isNull(client.archivedAt), eq(gym.cardQr, true)));
  return row ?? null;
});

/** What the member sees on their phone: only what is printed on the card. */
export async function getPublicCard(token: string) {
  const member = await getCardMember(token);
  if (!member) return null;
  const subs = await db
    .select({ planName: subscription.planName, startDate: subscription.startDate, endDate: subscription.endDate, status: subscription.status })
    .from(subscription)
    .where(and(eq(subscription.clientId, member.id), eq(subscription.gymId, member.gym.id)));
  const today = todayIn(member.gym.timezone);
  const card = await memberCardProps({ gym: member.gym }, member, subs, today, `/c/${token}/logo`);
  const { state, validThru } = card.validity;
  return { gym: member.gym, card, daysLeft: state === "active" && validThru ? diffDays(today, validThru) : null };
}
