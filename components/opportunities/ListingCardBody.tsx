import { Badge } from "@/components/ui/Badge";
import { Money } from "@/components/teams/ui";
import { categoryLabel } from "@/lib/ecosystem/evogovcon";
import { formatInZone, daysUntil } from "@/lib/time";

export type ListingCardData = {
  category: string;
  sourceType: string;
  title: string;
  summary: string;
  amendedAt?: Date | null;
  amendmentNote?: string | null;
  estimatedValue: string | number | null;
  currency: string | null;
  deadlineAt: Date | null;
  deadlineTz: string | null;
  expiresAt: Date | string | null;
  location: string | null;
  teamingPolicy: "open" | "invite_only" | "no_teaming" | string | null;
};

/**
 * The top of a marketplace listing card. The marketplace and the draft preview
 * both render this, so a preview shows exactly what members will see.
 */
export function ListingCardBody({ l }: { l: ListingCardData }) {
  const d = daysUntil(l.deadlineAt ?? l.expiresAt);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="cyan">{categoryLabel(l.category).toUpperCase()}</Badge>
        {l.sourceType === "evogovcon" ? (
          <Badge tone="teal">via EVOGOVCON</Badge>
        ) : (
          <Badge tone="muted">{l.sourceType === "member" ? "Member Submitted" : `Source: ${l.sourceType.toUpperCase()}`}</Badge>
        )}
      </div>
      <h2 className="mt-3 font-display text-lg font-bold text-white">{l.title}</h2>
      {l.amendedAt && (
        <p className="mt-1 text-[11px] font-semibold text-amber-300">
          Amended {formatInZone(l.amendedAt, l.deadlineTz)}
          {l.amendmentNote ? `: ${l.amendmentNote}` : ""}
        </p>
      )}
      <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-300">{l.summary}</p>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
        <div>
          <dt className="text-slate-500">Estimated value</dt>
          <dd className="text-slate-200"><Money amount={l.estimatedValue} currency={l.currency} /></dd>
        </div>
        <div>
          <dt className="text-slate-500">Deadline</dt>
          <dd className={d !== null && d <= 7 ? "text-amber-300" : "text-slate-200"}>
            {l.deadlineAt
              ? formatInZone(l.deadlineAt, l.deadlineTz)
              : l.expiresAt
                ? formatInZone(l.expiresAt, "America/Chicago")
                : "Not stated"}
            {d !== null ? ` (${d} day${d === 1 ? "" : "s"})` : ""}
          </dd>
        </div>
        {l.location && (
          <div>
            <dt className="text-slate-500">Location</dt>
            <dd className="text-slate-200">{l.location}</dd>
          </div>
        )}
        <div>
          <dt className="text-slate-500">Teaming</dt>
          <dd className="text-slate-200">
            {l.teamingPolicy === "no_teaming" ? "Not allowed" : l.teamingPolicy === "invite_only" ? "Invitation only" : "Open"}
          </dd>
        </div>
      </dl>
    </>
  );
}
