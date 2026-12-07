import { requireOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { moderateOpportunity } from "@/app/actions/opportunities";
import { AdminOpportunityForm } from "@/components/opportunities/AdminOpportunityForm";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { isFeedAutoPublish, isFeedConfigured } from "@/lib/ecosystem/evogovcon-feed-config";

const FEED_PATH = "/api/v1/ecosystem/evogovcon/opportunities";

export default async function OpportunityAdminPage() {
  const org = await requireOrg();

  const [{ rows: items }, { rows: feedStats }] = await Promise.all([
    safeQuery<{
    id: string;
    title: string;
    category: string;
    source_type: string;
    status: string;
    summary: string;
    business_name: string | null;
    created_at: string | Date;
    external_source_id: string | null;
  }>(
    `SELECT opp.id, opp.title, opp.category, opp.source_type, opp.status, opp.summary,
            opp.created_at, opp.external_source_id, m.business_name
     FROM opportunities opp
     LEFT JOIN members m ON m.id = opp.member_id
     WHERE opp.org_id = ?
     ORDER BY FIELD(opp.status, 'pending', 'approved', 'expired', 'archived'), opp.created_at DESC`,
    [org.id]
    ),
    safeQuery<{ status: string; total: number; last_received: string | Date | null }>(
      `SELECT status, COUNT(*) AS total, MAX(updated_at) AS last_received
       FROM opportunities
       WHERE org_id = ? AND source_type = 'evogovcon' AND external_source_id IS NOT NULL
       GROUP BY status`,
      [org.id]
    ),
  ]);

  const feedConfigured = isFeedConfigured();
  const autoPublish = isFeedAutoPublish();
  const feedCount = (status: string) =>
    Number(feedStats.find((r) => r.status === status)?.total ?? 0);
  const lastReceived = feedStats
    .map((r) => (r.last_received ? new Date(r.last_received).getTime() : 0))
    .reduce((a, b) => Math.max(a, b), 0);
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Opportunity Center Moderation &amp; Publishing
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Review member-submitted opportunities and publish curated EVOALLIANCE or EVOGOVCON opportunities.
        </p>
      </div>

      <Card>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div>
            <h2 className="font-display text-lg font-bold text-white">EVOGOVCON Opportunity Feed</h2>
            <p className="mt-1 text-xs text-slate-400">
              EVOGOVCON pushes curated solicitations here automatically. Re-sent items update in place, withdrawn items are hidden, and listings disappear after their response deadline.
            </p>
          </div>
          <Badge tone={feedConfigured ? "green" : "amber"}>
            {feedConfigured ? "Feed Enabled" : "Feed Not Configured"}
          </Badge>
        </div>
        <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-white/10 p-3">
            <dt className="text-slate-400">Publishing</dt>
            <dd className="mt-1 font-semibold text-white">
              {autoPublish ? "Automatic" : "Admin approval required"}
            </dd>
          </div>
          <div className="rounded-lg border border-white/10 p-3">
            <dt className="text-slate-400">Awaiting approval</dt>
            <dd className="mt-1 font-semibold text-white">{feedCount("pending")}</dd>
          </div>
          <div className="rounded-lg border border-white/10 p-3">
            <dt className="text-slate-400">Live from feed</dt>
            <dd className="mt-1 font-semibold text-white">{feedCount("approved")}</dd>
          </div>
          <div className="rounded-lg border border-white/10 p-3">
            <dt className="text-slate-400">Last update received</dt>
            <dd className="mt-1 font-semibold text-white">
              {lastReceived ? new Date(lastReceived).toLocaleString() : "Never"}
            </dd>
          </div>
        </dl>
        <p className="mt-4 break-all text-[11px] text-slate-400">
          Endpoint: <code className="text-slate-200">POST {siteUrl}{FEED_PATH}</code>
          {!feedConfigured &&
            " · Set EVOGOVCON_FEED_SECRET (32+ characters) on the server to enable it."}
        </p>
      </Card>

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
                    {item.source_type === "evogovcon" && item.status === "expired"
                      ? "WITHDRAWN"
                      : item.status.toUpperCase()}
                  </Badge>
                  {item.external_source_id && <Badge tone="teal">EVOGOVCON Feed</Badge>}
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
