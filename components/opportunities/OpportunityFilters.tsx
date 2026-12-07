import Link from "next/link";
import {
  OPPORTUNITY_CATEGORIES,
  OPPORTUNITY_SOURCES,
  opportunityFilterHref,
} from "@/lib/ecosystem/evogovcon";

const pillBase =
  "rounded-full border px-3 py-1 text-xs font-medium transition-colors";
const pillIdle =
  "border-white/12 bg-[#06213B] text-slate-300 hover:border-[#22C8E5]/60 hover:text-white";
const pillActive = "border-[#22C8E5] bg-[#22C8E5]/15 text-[#56DAF0]";

/**
 * Source tabs + category pills. Plain links (no client JS) so filters are
 * shareable, crawlable, and work on the server-rendered page.
 */
export function OpportunityFilters({
  basePath,
  source,
  category,
  extraParams = {},
}: {
  basePath: string;
  source: string;
  category: string;
  extraParams?: Record<string, string | undefined>;
}) {
  const href = (next: { source?: string; category?: string }) =>
    opportunityFilterHref(basePath, {
      ...extraParams,
      source: next.source ?? source,
      category: next.category ?? category,
    });

  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Filter opportunities by source"
        className="flex flex-wrap gap-1 border-b border-white/10"
      >
        {OPPORTUNITY_SOURCES.map((s) => {
          const active = s.value === source;
          return (
            <Link
              key={s.value || "all"}
              href={href({ source: s.value })}
              aria-current={active ? "page" : undefined}
              className={`-mb-px border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                active
                  ? "border-[#22C8E5] text-white"
                  : "border-transparent text-slate-400 hover:text-white"
              }`}
            >
              {s.label}
            </Link>
          );
        })}
      </nav>

      <div aria-label="Filter opportunities by category" className="flex flex-wrap gap-2">
        <Link
          href={href({ category: "" })}
          className={`${pillBase} ${category === "" ? pillActive : pillIdle}`}
        >
          All Categories
        </Link>
        {OPPORTUNITY_CATEGORIES.map((c) => {
          const active = c.value === category;
          return (
            <Link
              key={c.value}
              href={href({ category: active ? "" : c.value })}
              aria-pressed={active}
              className={`${pillBase} ${active ? pillActive : pillIdle}`}
            >
              {c.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
