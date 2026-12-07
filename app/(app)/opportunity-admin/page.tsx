import { requireOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { moderateOpportunity } from "@/app/actions/opportunities";
import { AdminOpportunityForm } from "@/components/opportunities/AdminOpportunityForm";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export default async function OpportunityAdminPage() {
  const org = await requireOrg();

  const { rows: items } = await safeQuery<{
    id: string;
    title: string;
    category: string;
    source_type: string;
    status: string;
    summary: string;
    business_name: string | null;
    created_at: string | Date;
  }>(
    `SELECT opp.id, opp.title, opp.category, opp.source_type, opp.status, opp.summary,
            opp.created_at, m.business_name
     FROM opportunities opp
     LEFT JOIN members m ON m.id = opp.member_id
     WHERE opp.org_id = ?
     ORDER BY FIELD(opp.status, 'pending', 'approved', 'expired', 'archived'), opp.created_at DESC`,
    [org.id]
  );

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Opportunity Center Moderation &amp; Publishing
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Review member-submitted opportunities and publish curated EVOALLIANCE or EVOGovCon opportunities.
        </p>
      </div>

      <AdminOpportunityForm />

      <Card>
        <h2 className="font-display text-lg font-bold text-white">
          All Opportunity Submissions ({items.length})
        </h2>
        <div className="mt-4 divide-y divide-white/10">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      item.status === "approved"
                        ? "green"
                        : item.status === "pending"
                          ? "amber"
                          : "muted"
                    }
                  >
                    {item.status.toUpperCase()}
                  </Badge>
                  <Badge tone="cyan">
                    {item.category.replace(/_/g, " ").toUpperCase()}
                  </Badge>
                  <span className="text-xs text-slate-400">
                    Source: {item.source_type.toUpperCase()}
                    {item.business_name ? ` (${item.business_name})` : ""}
                  </span>
                </div>
                <div className="mt-1.5 font-semibold text-white">{item.title}</div>
                <p className="mt-1 text-xs text-slate-300">{item.summary}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                {item.status !== "approved" && (
                  <form action={moderateOpportunity.bind(null, item.id, "approved")}>
                    <Button type="submit" size="sm">
                      Approve
                    </Button>
                  </form>
                )}
                {item.status !== "archived" && (
                  <form action={moderateOpportunity.bind(null, item.id, "archived")}>
                    <Button type="submit" size="sm" variant="outline">
                      Archive
                    </Button>
                  </form>
                )}
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <p className="py-6 text-xs text-slate-400">
              No opportunities submitted yet.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
