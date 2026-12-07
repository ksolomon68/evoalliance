import { requireMember } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { toggleSaveOpportunity } from "@/app/actions/opportunities";
import { MemberOpportunityForm } from "@/components/opportunities/MemberOpportunityForm";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export default async function PortalOpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; saved?: string }>;
}) {
  const member = await requireMember();
  const sp = await searchParams;

  const [{ rows: opps }, { rows: savedRows }] = await Promise.all([
    safeQuery<{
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
      `SELECT opp.id, opp.title, opp.category, opp.source_type, opp.summary,
              opp.location, opp.expires_at, opp.external_url, m.business_name
       FROM opportunities opp
       LEFT JOIN members m ON m.id = opp.member_id
       WHERE opp.org_id = ? AND opp.status = 'approved'
         AND (opp.expires_at IS NULL OR opp.expires_at >= NOW())
       ORDER BY opp.created_at DESC`,
      [member.orgId]
    ),
    safeQuery<{ opportunity_id: string }>(
      "SELECT opportunity_id FROM saved_opportunities WHERE member_id = ? AND org_id = ?",
      [member.id, member.orgId]
    ),
  ]);

  const savedSet = new Set(savedRows.map((s) => s.opportunity_id));
  const filtered = opps.filter((o) => {
    if (sp.category && o.category !== sp.category) return false;
    if (sp.saved === "1" && !savedSet.has(o.id)) return false;
    return true;
  });

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Business Opportunity Center
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Moderated member-submitted and externally curated contracts, RFPs, subcontracting, and strategic partnerships.
          </p>
        </div>
        <a
          href="https://evogovcon.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-semibold text-[#22C8E5] hover:underline"
        >
          Full GovCon Intelligence on EVOGOVCON ↗
        </a>
      </div>

      {/* Active Opportunities */}
      <div className="grid gap-5 md:grid-cols-2">
        {filtered.map((opp) => {
          const isSaved = savedSet.has(opp.id);
          return (
            <Card key={opp.id} className="flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="cyan">
                    {opp.category.replace(/_/g, " ").toUpperCase()}
                  </Badge>
                  <Badge tone={opp.source_type === "member" ? "muted" : "teal"}>
                    {opp.source_type === "member"
                      ? "Member Submitted"
                      : `Source: ${opp.source_type.toUpperCase()}`}
                  </Badge>
                </div>
                <h2 className="mt-3 font-display text-lg font-bold text-white">
                  {opp.title}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  {opp.summary}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-slate-400">
                <div>
                  {opp.business_name ?? "EVOALLIANCE Curated"}
                  {opp.expires_at
                    ? ` · Closes ${new Date(opp.expires_at).toLocaleDateString()}`
                    : ""}
                </div>
                <div className="flex items-center gap-2">
                  {opp.external_url && (
                    <a
                      href={opp.external_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#22C8E5] hover:underline"
                    >
                      Details ↗
                    </a>
                  )}
                  <form action={toggleSaveOpportunity.bind(null, opp.id)}>
                    <Button type="submit" size="sm" variant="ghost">
                      {isSaved ? "★ Saved" : "☆ Save"}
                    </Button>
                  </form>
                </div>
              </div>
            </Card>
          );
        })}

        {filtered.length === 0 && (
          <Card className="col-span-full border-dashed border-white/20 py-10 text-center text-xs text-slate-300">
            No approved opportunities match the current filter. Submit an opportunity below to engage fellow Alliance members.
          </Card>
        )}
      </div>

      <MemberOpportunityForm />
    </div>
  );
}
