import Link from "next/link";
import { getCurrentOrg } from "@/lib/auth/session";
import { safeQueryOne } from "@/lib/db/mysql";
import { StatCard } from "@/components/ui/StatCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default async function DashboardPage() {
  const org = await getCurrentOrg();

  const [
    { row: memberCounts },
    { row: connCounts },
    { row: oppCounts },
    { row: refCounts },
  ] = await Promise.all([
    safeQueryOne<{
      active_count: number;
      pending_count: number;
      lapsed_count: number;
      founding_count: number;
    }>(
      `SELECT
         SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_count,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_count,
         SUM(CASE WHEN status = 'lapsed' THEN 1 ELSE 0 END) as lapsed_count,
         SUM(CASE WHEN is_founding = 1 AND status != 'archived' THEN 1 ELSE 0 END) as founding_count
       FROM members
       WHERE org_id = ? AND status != 'archived'`,
      [org!.id]
    ),
    safeQueryOne<{ accepted_cnt: number }>(
      "SELECT COUNT(*) as accepted_cnt FROM business_connections WHERE org_id = ? AND status = 'accepted'",
      [org!.id]
    ),
    safeQueryOne<{ pending_opp: number; live_opp: number }>(
      `SELECT
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_opp,
         SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as live_opp
       FROM opportunities WHERE org_id = ?`,
      [org!.id]
    ),
    safeQueryOne<{ ref_cnt: number }>(
      "SELECT COUNT(*) as ref_cnt FROM referrals WHERE org_id = ?",
      [org!.id]
    ),
  ]);

  const activeCount = Number(memberCounts?.active_count ?? 0);
  const pendingCount = Number(memberCounts?.pending_count ?? 0);
  const foundingCount = Number(memberCounts?.founding_count ?? 0);
  const acceptedConnections = Number(connCounts?.accepted_cnt ?? 0);
  const pendingOpportunities = Number(oppCounts?.pending_opp ?? 0);
  const liveOpportunities = Number(oppCounts?.live_opp ?? 0);
  const totalReferrals = Number(refCounts?.ref_cnt ?? 0);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="cyan">Executive Command Console</Badge>
            <span className="text-xs text-slate-400">{org?.marketRegion}</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
            {org?.name} Operational Overview
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            All metrics below reflect verified database records — zero fabricated or estimated statistics.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active Alliance Members" value={activeCount} />
        <StatCard label="Founding Cohort Members" value={foundingCount} />
        <StatCard label="Pending Applications" value={pendingCount} />
        <StatCard label="Accepted Connections" value={acceptedConnections} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="flex flex-col justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
              Opportunity Moderation
            </div>
            <div className="mt-2 font-display text-2xl font-bold text-white">
              {pendingOpportunities} Pending · {liveOpportunities} Live
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Review member RFPs, partnerships, and curated EVOGovCon listings.
            </p>
          </div>
          <Link
            href="/opportunity-admin"
            className="mt-4 text-xs font-semibold text-[#22C8E5] hover:underline"
          >
            Open Moderation Queue →
          </Link>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
              Strategic Referrals
            </div>
            <div className="mt-2 font-display text-2xl font-bold text-white">
              {totalReferrals}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Verified peer-to-peer referrals exchanged across the network.
            </p>
          </div>
          <Link
            href="/referrals"
            className="mt-4 text-xs font-semibold text-[#22C8E5] hover:underline"
          >
            Inspect Referral Velocity →
          </Link>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
              Membership Architecture
            </div>
            <div className="mt-2 font-display text-lg font-bold text-white">
              Dynamic Tier Configuration
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Manage Founding, Business, Corporate, Enterprise, and Sponsorship entitlements.
            </p>
          </div>
          <Link
            href="/settings/membership"
            className="mt-4 text-xs font-semibold text-[#22C8E5] hover:underline"
          >
            Configure Membership Tiers →
          </Link>
        </Card>
      </div>
    </div>
  );
}
