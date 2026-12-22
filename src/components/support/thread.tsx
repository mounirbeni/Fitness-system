import { getFormatter, getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import type { MessageRow } from "@/server/queries/support";

/** Conversation bubbles. `side` decides which party is shown on the right. */
export async function Thread({ messages, mine }: { messages: MessageRow[]; mine: "gym" | "platform" }) {
  const t = await getTranslations();
  const f = await getFormatter();
  return (
    <ol className="space-y-3">
      {messages.map((m) => {
        const right = mine === "platform" ? m.fromPlatform : !m.fromPlatform;
        return (
          <li key={m.id} className={cn("flex", right ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-xs", right ? "rounded-ee-md bg-primary text-primary-foreground" : "rounded-es-md border bg-card")}>
              <p className={cn("mb-1 text-xs font-medium", right ? "text-primary-foreground/80" : "text-muted-foreground")}>
                {m.fromPlatform ? t("support.team") : (m.authorName ?? t("support.you"))} · {f.dateTime(m.createdAt, { dateStyle: "medium", timeStyle: "short" })}
              </p>
              <p className="leading-relaxed break-words whitespace-pre-wrap">{m.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
