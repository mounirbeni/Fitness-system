import { cn } from "@/lib/utils";

/** Private member photo (served by an authenticated route) or initials. */
export function MemberAvatar({
  id,
  name,
  hasPhoto,
  version,
  className,
}: {
  id: string;
  name: string;
  hasPhoto: boolean;
  version?: number;
  className?: string;
}) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  if (hasPhoto) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/members/${id}/photo?v=${version ?? 0}`}
        alt={name}
        className={cn("size-9 shrink-0 rounded-full object-cover ring-1 ring-border", className)}
        loading="lazy"
      />
    );
  }
  return (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary", className)}>
      {initials}
    </span>
  );
}
