import { safeQuery } from "@/lib/db/mysql";
import { DEFAULT_ORG_SLUG } from "@/lib/auth/constants";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Business Opportunity Center",
};

const OPPORTUNITY_CATEGORIES = [
  "Strategic Partnerships",
  "Government Contracts",
  "Commercial Contracts",
  "Subcontracting",
  "Supplier Opportunities",
  "Requests for Proposals (RFP)",
  "Requests for Qualifications (RFQ)",
  "Strategic Referrals",
  "Joint Ventures",
  "Collaboration",
  "Workforce Opportunities",
  "Sponsorships",
];

export default async function PublicOpportunitiesPage() {
  const { rows: opportunities } = await safeQuery<{
    id: string;
    title: string;
    category: string;
    source_type: string;
    summary: string;
    location: string | null;
    expires_at: string | Date | null;
    business_name: string | null;
  }>(
    `SELECT opp.id, opp.title, opp.category, opp.source_type, opp.summary, opp.location, opp.expires_at,
            m.business_name
     FROM opportunities opp
     INNER JOIN organizations o ON o.id = opp.org_id
     LEFT JOIN members m ON m.id = opp.member_id
     WHERE o.slug = ? AND opp.status = 'approved'
       AND (opp.expires_at IS NULL OR opp.expires_at >= NOW())
     ORDER BY opp.created_at DESC
     LIMIT 12`,
    [DEFAULT_ORG_SLUG]
  );

  return (
    <div className="mx-auto max-w-7xl px-6 py-20 lg:px-8">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div className="max-w-3xl">
          <Badge tone="cyan">Business Opportunity Center</Badge>
          <h1 className="mt-3 font-display text-4xl font-extrabold text-white">
            Where Capabilities Meet Active Demand
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            Discover moderated member-submitted and externally sourced procurement, teaming, subcontracting, joint venture, and commercial opportunities. For full federal/state solicitation intelligence, EVOAlliance connects directly with{" "}
            <a
              href="https://evogovcon.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#22C8E5] underline"
            >
              EVOGovCon
            </a>
            .
          </p>
        </div>
        <ButtonLink href="/portal/opportunities" size="sm">
          Post or Save Opportunities
        </ButtonLink>
      </div>

      {/* Category Taxonomy Pills */}
      <div className="mt-8 flex flex-wrap gap-2">
        {OPPORTUNITY_CATEGORIES.map((cat) => (
          <span
            key={cat}
            className="rounded-full border border-white/12 bg-[#06213B] px-3 py-1 text-xs font-medium text-slate-300"
          >
            {cat}
          </span>
        ))}
      </div>

      <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {opportunities.map((opp) => (
          <Card key={opp.id} className="flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone="cyan">
                  {opp.category.replace(/_/g, " ").toUpperCase()}
                </Badge>
                <Badge tone={opp.source_type === "member" ? "muted" : "teal"}>
                  Source: {opp.source_type.toUpperCase()}
                </Badge>
              </div>
              <h2 className="mt-3 font-display text-lg font-bold text-white">
                {opp.title}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                {opp.summary}
              </p>
            </div>
            <div className="mt-4 border-t border-white/10 pt-3 text-[11px] text-slate-400">
              {opp.business_name ? `Posted by ${opp.business_name}` : "Curated by EVOAlliance"}
              {opp.location ? ` · ${opp.location}` : ""}
            </div>
          </Card>
        ))}

        {opportunities.length === 0 && (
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
                href="https://evogovcon.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:border-[#22C8E5]"
              >
                Explore EVOGovCon ↗
              </a>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
