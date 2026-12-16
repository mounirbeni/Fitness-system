import { getTranslations } from "next-intl/server";
import { cardNumber, type CardValidity } from "@/lib/member-card";
import { cn } from "@/lib/utils";

export type MemberCardProps = {
  gymName: string;
  /** URL of the gym logo, or null to fall back to the gym's initials. */
  logoUrl: string | null;
  firstName: string;
  lastName: string;
  memberNumber: number;
  planName: string | null;
  validity: CardValidity;
  /** QR code SVG markup (gym setting), or null to show the logo in its place. */
  qrSvg: string | null;
  className?: string;
};

const short = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : "—");

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter((w) => /[\p{L}\p{N}]/u.test(w))
      .slice(0, 2)
      .map((w) => [...w][0]!.toUpperCase())
      .join("") || "•"
  );
}

/** Contact chip, drawn so it prints crisply at any size. */
function Chip() {
  return (
    <svg viewBox="0 0 50 38" aria-hidden className="h-auto w-[11.5cqw] drop-shadow-[0_0.3cqw_0.4cqw_rgb(0_0_0/0.35)]">
      <defs>
        <linearGradient id="mc-chip" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6e7a8" />
          <stop offset=".45" stopColor="#d4b05a" />
          <stop offset="1" stopColor="#a8822e" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="49" height="37" rx="6.5" fill="url(#mc-chip)" stroke="#8a6a22" strokeOpacity=".6" />
      <g fill="none" stroke="#7a5c1c" strokeOpacity=".55" strokeWidth="1.1">
        <path d="M0.5 13h15M0.5 25h15M34.5 13h15M34.5 25h15M15.5 0.5v37M34.5 0.5v37" />
        <rect x="15.5" y="9" width="19" height="20" rx="4" />
      </g>
    </svg>
  );
}

function LogoTile({ logoUrl, gymName, big }: { logoUrl: string | null; gymName: string; big?: boolean }) {
  return logoUrl ? (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden bg-white", big ? "size-[26cqw] rounded-[3.2cqw] p-[2.6cqw]" : "size-[8.5cqw] rounded-[1.8cqw] p-[0.9cqw]")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logoUrl} alt="" className="max-h-full max-w-full object-contain" />
    </span>
  ) : (
    <span
      className={cn(
        "grid shrink-0 place-items-center bg-primary font-bold text-primary-foreground ring-white/25",
        big ? "size-[26cqw] rounded-[3.2cqw] text-[10cqw] ring-[0.4cqw]" : "size-[8.5cqw] rounded-[1.8cqw] text-[3.4cqw] ring-[0.25cqw]",
      )}
    >
      {initials(gymName)}
    </span>
  );
}

/**
 * Bank-card style member card (CR80 ratio) in the gym's own colours.
 * Sized with container units: it scales to whatever width it is given and
 * prints at exactly 85.6 × 54 mm when that is the width.
 */
export async function MemberCard({ gymName, logoUrl, firstName, lastName, memberNumber, planName, validity, qrSvg, className }: MemberCardProps) {
  const t = await getTranslations();
  const holder = `${firstName} ${lastName}`.toLocaleUpperCase("fr");
  const stateLabel = validity.state === "active" ? null : t(`card.state.${validity.state}`);

  return (
    <div className={cn("@container w-full", className)}>
      <div
        className="relative aspect-[85.6/54] overflow-hidden rounded-[4.2cqw] text-white shadow-[0_2cqw_5cqw_-1.5cqw_rgb(0_0_0/0.45)] [print-color-adjust:exact] print:shadow-none"
        style={{
          backgroundColor: "var(--sidebar)",
          backgroundImage: [
            "radial-gradient(circle at 100% 0%, color-mix(in oklab, var(--primary) 75%, transparent), transparent 58%)",
            "radial-gradient(circle at 0% 115%, color-mix(in oklab, var(--primary) 40%, transparent), transparent 55%)",
            "linear-gradient(135deg, var(--sidebar), color-mix(in oklab, var(--sidebar) 70%, black))",
          ].join(","),
        }}
        role="img"
        aria-label={t("card.aria", { name: holder, gym: gymName, until: validity.validThru ? short(validity.validThru) : "—" })}
      >
        {/* Fine guilloché-like waves, as on bank cards. */}
        <svg aria-hidden viewBox="0 0 856 540" preserveAspectRatio="none" className="absolute inset-0 size-full opacity-[0.09]">
          <g fill="none" stroke="white" strokeWidth="1.2">
            {Array.from({ length: 14 }, (_, i) => (
              <path key={i} d={`M-20 ${150 + i * 26} C 200 ${40 + i * 26}, 520 ${330 + i * 26}, 880 ${120 + i * 26}`} />
            ))}
          </g>
        </svg>

        <div className="relative flex h-full gap-[3cqw] p-[5cqw]">
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex min-w-0 items-center gap-[2cqw]">
              {qrSvg ? <LogoTile logoUrl={logoUrl} gymName={gymName} /> : null}
              <span className="min-w-0">
                <span className="block truncate text-[3.9cqw] leading-tight font-bold tracking-[0.08em] uppercase">{gymName}</span>
                {planName ? <span className="block truncate text-[2.5cqw] leading-tight text-white/70">{planName}</span> : null}
              </span>
            </div>

            <div className="mt-auto grid gap-[2.2cqw]">
              <Chip />
              <p className="font-mono text-[6.1cqw] leading-none font-semibold tracking-[0.14em] whitespace-nowrap tabular-nums [text-shadow:0_0.25cqw_0.3cqw_rgb(0_0_0/0.45)]" dir="ltr">
                {cardNumber(memberNumber)}
              </p>
              <div className="flex items-end gap-[4.5cqw]" dir="ltr">
                <span className="grid">
                  <span className="text-[1.9cqw] leading-tight tracking-[0.12em] text-white/60 uppercase">{t("card.renewed")}</span>
                  <span className="font-mono text-[3.3cqw] leading-tight font-medium whitespace-nowrap tabular-nums">{short(validity.renewedOn)}</span>
                </span>
                <span className="grid">
                  <span className="text-[1.9cqw] leading-tight tracking-[0.12em] text-white/60 uppercase">{t("card.expires")}</span>
                  <span className="font-mono text-[3.3cqw] leading-tight font-medium whitespace-nowrap tabular-nums">{short(validity.validThru)}</span>
                </span>
                {stateLabel ? (
                  <span
                    className={cn(
                      "mb-[0.3cqw] rounded-full px-[1.6cqw] whitespace-nowrap py-[0.4cqw] text-[1.9cqw] font-semibold tracking-wide uppercase print:hidden",
                      validity.state === "expired" || validity.state === "none" ? "bg-red-500/90" : "bg-white/20",
                    )}
                  >
                    {stateLabel}
                  </span>
                ) : null}
              </div>
              <p className="truncate text-[4.1cqw] leading-tight font-semibold tracking-[0.06em] [text-shadow:0_0.25cqw_0.3cqw_rgb(0_0_0/0.45)]">{holder}</p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end justify-center">
            {qrSvg ? (
              <span className="grid size-[26cqw] place-items-center rounded-[3.2cqw] bg-white p-[2cqw] [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            ) : (
              <LogoTile logoUrl={logoUrl} gymName={gymName} big />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
