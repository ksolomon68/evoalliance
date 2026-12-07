import Link from "next/link";
import { safeQuery } from "@/lib/db/mysql";
import { DEFAULT_ORG_SLUG } from "@/lib/auth/constants";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { OpportunityFilters } from "@/components/opportunities/OpportunityFilters";
import { OpportunityHandoffLinks } from "@/components/opportunities/OpportunityHandoffLinks";
import {
  categoryLabel,
  evogovconUrl,
  normalizeCategory,
  normalizeSource,
} from "@/lib/ecosystem/evogovcon";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Business Opportunity Center",
};

const HOW_IT_WORKS = [
  {
    step: "1",
    title: "Track solicitations on EVOGOVCON",
    body: "Federal, state, and municipal procurement intelligence lives on EVOGOVCON.",
  },
  {
    step: "2",
    title: "Bring the opportunity to the Alliance",
    body: "Curated EVOGOVCON solicitations and member-posted teaming needs appear here.",
  },
  {
    step: "3",
    title: "Build your team here",
    body: "Find members with matching NAICS codes, capabilities, and certifications, then request an introduction.",
  },
];

export default async function PublicOpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string; category?: string }>;
}) {
  const sp = await searchParams;
  const source = normalizeSource(sp.source);
  const category = normalizeCategory(sp.category);

  const where: string[] = [];
  const params: string[] = [DEFAULT_ORG_SLUG];
  if (source) {
    where.push("AND opp.source_type = ?");
    params.push(source);
  }
  if (category) {
    where.push("AND opp.category = ?");
    params.push(category);
  }

  const { rows: opportunities } = await safeQuery<{
    id: string;
    title: string;
    category: string;
    source_type: string;
    summary: string;
    location: string | null;
    expires_at: string | Date | null;
    external_url: string | null;
    business_name: string | null;
  }>(
    `SELECT opp.id, opp.title, opp.category, opp.source_type, opp.summary, opp.location, opp.expires_at,
            opp.external_url, m.business_name
     FROM opportunities opp
     INNER JOIN organizations o ON o.id = opp.org_id
     LEFT JOIN members m ON m.id = opp.member_id
     WHERE o.slug = ? AND opp.status = 'approved'
       AND (opp.expires_at IS NULL OR opp.expires_at >= NOW())
       ${where.join(" ")}
     ORDER BY opp.created_at DESC
     LIMIT 24`,
    params
  );

  const filtered = Boolean(source || category);

  return (
    <div className="mx-auto max-w-7xl px-6 py-20 lg:px-8">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div className="max-w-3xl">
          <Badge tone="cyan">Business Opportunity Center</Badge>
          <h1 className="mt-3 font-display text-4xl font-extrabold text-white">
            Where Capabilities Meet Active Demand
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            Track solicitations on{" "}
            <a
              href={evogovconUrl("opportunities_header_text")}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#22C8E5] underline"
            >
              EVOGOVCON
            </a>
            . Build your team here. Browse curated government solicitations alongside member-posted teaming, subcontracting, joint venture, and commercial opportunities, then find Alliance members with the capabilities to win them.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/portal/opportunities" size="sm">
            Post or Save Opportunities
          </ButtonLink>
          <a
            href={evogovconUrl("opportunities_header_button")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:border-[#22C8E5]"
          >
            Search Solicitations on EVOGOVCON ↗
          </a>
        </div>
      </div>

      {/* How EVOGOVCON + EVOALLIANCE work together */}
      <ol className="mt-10 grid gap-4 md:grid-cols-3">
        {HOW_IT_WORKS.map((s) => (
          <li
            key={s.step}
            className="flex gap-3 rounded-xl border border-white/10 bg-[#06213B]/60 p-4"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#22C8E5]/15 text-xs font-bold text-[#56DAF0]">
              {s.step}
            </span>
            <div>
              <p className="text-sm font-bold text-white">{s.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-10">
        <OpportunityFilters basePath="/opportunities" source={source} category={category} />
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {opportunities.map((opp) => (
          <Card key={opp.id} className="flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone="cyan">{categoryLabel(opp.category).toUpperCase()}</Badge>
                {opp.source_type === "evogovcon" ? (
                  <Badge tone="teal">via EVOGOVCON</Badge>
                ) : (
                  <Badge tone="muted">
                    {opp.source_type === "member"
                      ? "Member Submitted"
                      : `Source: ${opp.source_type.toUpperCase()}`}
                  </Badge>
                )}
              </div>
              <h2 className="mt-3 font-display text-lg font-bold text-white">
                {opp.title}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                {opp.summary}
              </p>
            </div>
            <div className="mt-4 flex flex-col gap-3 border-t border-white/10 pt-3">
              <div className="text-[11px] text-slate-400">
                {opp.business_name
                  ? `Posted by ${opp.business_name}`
                  : opp.source_type === "evogovcon"
                    ? "Sourced from EVOGOVCON"
                    : "Curated by EVOALLIANCE"}
                {opp.location ? ` · ${opp.location}` : ""}
                {opp.expires_at
                  ? ` · Closes ${new Date(opp.expires_at).toLocaleDateString()}`
                  : ""}
              </div>
              <OpportunityHandoffLinks
                opportunityId={opp.id}
                sourceType={opp.source_type}
                externalUrl={opp.external_url}
                placement="opportunities_card"
              />
            </div>
          </Card>
        ))}

        {opportunities.length === 0 && filtered && (
          <Card className="col-span-full border-dashed border-white/20 py-12 text-center">
            <p className="text-base font-bold text-white">
              No published opportunities match these filters.
            </p>
            <p className="mx-auto mt-1.5 max-w-xl text-xs text-slate-300">
              Try another category or source, or search live solicitations on EVOGOVCON.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link
                href="/opportunities"
                className="inline-flex items-center rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:border-[#22C8E5]"
              >
                Clear filters
              </Link>
              <a
                href={evogovconUrl("opportunities_empty_filtered")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:border-[#22C8E5]"
              >
                Search EVOGOVCON ↗
              </a>
            </div>
          </Card>
        )}

        {opportunities.length === 0 && !filtered && (
          <Card className="col-span-full border-dashed border-white/20 py-12 text-center">
            <Badge tone="amber">Moderated Opportunity Feed</Badge>
            <p className="mt-3 text-base font-bold text-white">
              No public opportunities are currently published.
            </p>
            <p className="mx-auto mt-1.5 max-w-xl text-xs text-slate-300">
              Verified Alliance Members can submit RFPs, RFQs, subcontracting needs, and partnership requests inside the Business Intelligence Hub, subject to Alliance Administrator moderation.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <ButtonLink href="/join" size="sm">
                Join to Access Opportunities
              </ButtonLink>
              <a
                href={evogovconUrl("opportunities_empty")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:border-[#22C8E5]"
              >
                Explore EVOGOVCON ↗
              </a>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
