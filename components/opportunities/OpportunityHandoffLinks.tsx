import Link from "next/link";
import {
  evogovconUrl,
  isEvogovconUrl,
  withEvogovconTracking,
} from "@/lib/ecosystem/evogovcon";

/**
 * The two hand-offs on every opportunity card:
 *  - out to the full solicitation (EVOGOVCON for EVOGOVCON-sourced listings)
 *  - in to EVOALLIANCE teaming-partner discovery
 */
export function OpportunityHandoffLinks({
  opportunityId,
  sourceType,
  externalUrl,
  placement,
}: {
  opportunityId: string;
  sourceType: string;
  externalUrl: string | null;
  placement: string;
}) {
  const fromEvogovcon = sourceType === "evogovcon" || isEvogovconUrl(externalUrl);

  // Prefer the stored solicitation link (tracked when it is on EVOGOVCON's
  // domain); fall back to the EVOGOVCON home page only when there is none.
  const detailsHref = externalUrl
    ? withEvogovconTracking(externalUrl, placement)
    : fromEvogovcon
      ? evogovconUrl(placement)
      : null;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {detailsHref && (
        <a
          href={detailsHref}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-semibold text-[#22C8E5] hover:underline"
        >
          {fromEvogovcon ? "View full solicitation on EVOGOVCON ↗" : "Details ↗"}
        </a>
      )}
      <Link
        href={`/portal/opportunities?team=${encodeURIComponent(opportunityId)}#teaming`}
        className="text-xs font-semibold text-white hover:text-[#22C8E5]"
      >
        Find a teaming partner →
      </Link>
    </div>
  );
}
