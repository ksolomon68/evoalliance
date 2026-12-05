import { getCurrentOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { StatCard } from "@/components/ui/StatCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type { MemberStatus } from "@/lib/types/database.types";

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export default async function AnalyticsPage() {
  const org = await getCurrentOrg();
  const now = new Date();
  const yearStart = new Date(now.getFullYear(), 0, 1);

  const [
    { rows: members },
    { rows: registrations },
    { rows: paidInvoices },
    { rows: connections },
    { rows: referrals },
    { rows: profiles },
    { rows: consents },
  ] = await Promise.all([
    safeQuery<{
      id: string;
      business_name: string;
      category: string | null;
      market_region?: string | null;
      status: MemberStatus;
      member_since: string | Date;
    }>(
      "SELECT id, business_name, category, market_region, status, member_since FROM members WHERE org_id = ?",
      [org!.id]
    ),
    safeQuery<{ member_id: string; registered_at: string | Date }>(
      "SELECT member_id, registered_at FROM event_registrations WHERE org_id = ?",
      [org!.id]
    ),
    safeQuery<{ amount: number; paid_at: string | Date | null }>(
      "SELECT amount, paid_at FROM dues_invoices WHERE org_id = ? AND status = 'paid'",
      [org!.id]
    ),
    safeQuery<{ status: string }>(
      "SELECT status FROM business_connections WHERE org_id = ?",
      [org!.id]
    ),
    safeQuery<{ status: string; self_reported_value: number | null }>(
      "SELECT status, self_reported_value FROM referrals WHERE org_id = ?",
      [org!.id]
    ),
    safeQuery<{ ai_readiness_level: string; govcon_experience: string }>(
      "SELECT ai_readiness_level, govcon_experience FROM business_profiles WHERE org_id = ?",
      [org!.id]
    ),
    safeQuery<{ target_division: string; consented: number | boolean }>(
      "SELECT target_division, consented FROM ecosystem_consents WHERE org_id = ? AND consented = 1",
      [org!.id]
    ),
  ]);

  const activeMembers = members.filter((m) => m.status === "active");
  const lapsedMembers = members.filter((m) => m.status === "lapsed");

  const retentionRate =
    activeMembers.length + lapsedMembers.length > 0
      ? Math.round(
          (activeMembers.length / (activeMembers.length + lapsedMembers.length)) * 100
        )
      : null;

  const newMembersYtd = members.filter(
    (m) => new Date(m.member_since) >= yearStart
  ).length;

  const collectedYtd = paidInvoices
    .filter((i) => i.paid_at && new Date(i.paid_at) >= yearStart)
    .reduce((sum, i) => sum + Number(i.amount), 0);

  const acceptedConnections = connections.filter((c) => c.status === "accepted").length;
  const selfReportedReferralTotal = referrals.reduce(
    (sum, r) => sum + Number(r.self_reported_value ?? 0),
    0
  );

  // Geographic Distribution
  const regionMap = new Map<string, number>();
  activeMembers.forEach((m) => {
    const reg = m.market_region?.trim() || "Dallas-Fort Worth, TX";
    regionMap.set(reg, (regionMap.get(reg) ?? 0) + 1);
  });
  const geographicDistribution = Array.from(regionMap.entries()).sort(
    (a, b) => b[1] - a[1]
  );

  // AI & GovCon Readiness Trends
  const aiAssessed = profiles.filter(
    (p) => p.ai_readiness_level && p.ai_readiness_level !== "unassessed"
  ).length;
  const govconActive = profiles.filter(
    (p) => p.govcon_experience && p.govcon_experience !== "none"
  ).length;

  // Monthly Growth
  const monthCounts = new Array(now.getMonth() + 1).fill(0);
  members.forEach((m) => {
    const d = new Date(m.member_since);
    if (d >= yearStart && d.getMonth() <= now.getMonth()) {
      monthCounts[d.getMonth()]++;
    }
  });
  const membershipGrowth = monthCounts.map((_, i) => ({
    month: MONTH_NAMES[i],
    count: monthCounts.slice(0, i + 1).reduce((sum, c) => sum + c, 0),
  }));
  const growthMax = Math.max(1, ...membershipGrowth.map((m) => m.count));

  return (
    <div className="flex flex-col gap-8">
      <div>
        <div className="flex items-center gap-2">
          <Badge tone="cyan">Verified Platform Telemetry</Badge>
        </div>
        <h1 className="mt-2 font-display text-2xl font-bold text-white">
          Executive Intelligence &amp; Network Performance
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Verified operational metrics across membership health, network collaboration, readiness trends, and EVOBRAND ONE ecosystem alignment.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Retention Rate (Verified)"
          value={retentionRate != null ? `${retentionRate}%` : "—"}
        />
        <StatCard label="New Members YTD (Verified)" value={newMembersYtd} />
        <StatCard
          label="Revenue Collected YTD (Verified)"
          value={`$${collectedYtd.toLocaleString()}`}
        />
        <StatCard
          label="Event Registrations (Verified)"
          value={registrations.length}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">
              Collaboration &amp; Referral Velocity
            </h2>
            <Badge tone="cyan">Network</Badge>
          </div>
          <dl className="mt-4 flex flex-col gap-3 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-400">Connection Requests (Verified)</dt>
              <dd className="font-mono font-bold text-white">{connections.length}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Accepted Partnerships/Connections</dt>
              <dd className="font-mono font-bold text-[#22C8E5]">
                {acceptedConnections}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Strategic Referrals Sent (Verified)</dt>
              <dd className="font-mono font-bold text-white">{referrals.length}</dd>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-2">
              <dt className="text-amber-300">
                Member Self-Reported Referral Value (Estimate)
              </dt>
              <dd className="font-mono font-bold text-amber-300">
                ${selfReportedReferralTotal.toLocaleString()}
              </dd>
            </div>
          </dl>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">
              Readiness &amp; Ecosystem Opt-Ins
            </h2>
            <Badge tone="cyan">EVOBRAND ONE</Badge>
          </div>
          <dl className="mt-4 flex flex-col gap-3 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-400">Structured Intelligence Profiles</dt>
              <dd className="font-mono font-bold text-white">{profiles.length}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">GovCon Active / Exploring</dt>
              <dd className="font-mono font-bold text-white">{govconActive}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">AI Readiness Benchmarked</dt>
              <dd className="font-mono font-bold text-white">{aiAssessed}</dd>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-2">
              <dt className="text-slate-400">Active Cross-Division Consents</dt>
              <dd className="font-mono font-bold text-[#22C8E5]">{consents.length}</dd>
            </div>
          </dl>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">
              Geographic Membership Distribution
            </h2>
            <Badge tone="muted">Markets</Badge>
          </div>
          <div className="mt-4 flex flex-col gap-2.5 text-xs">
            {geographicDistribution.map(([region, cnt]) => (
              <div key={region} className="flex items-center justify-between">
                <span className="truncate text-slate-300">{region}</span>
                <span className="font-mono font-bold text-white">{cnt}</span>
              </div>
            ))}
            {geographicDistribution.length === 0 && (
              <p className="text-slate-400">No active members recorded yet.</p>
            )}
          </div>
        </Card>
      </div>

      {/* Cumulative YTD Growth */}
      <Card>
        <div className="mb-3 text-sm font-bold text-white">
          Cumulative Membership Growth ({now.getFullYear()} — Verified)
        </div>
        <div className="flex flex-col gap-2">
          {membershipGrowth.map((m) => (
            <div key={m.month} className="flex items-center gap-3 text-xs">
              <div className="w-8 shrink-0 text-slate-400">{m.month}</div>
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/5">
                <div
                  className="h-full rounded-full bg-[#22C8E5]"
                  style={{ width: `${(m.count / growthMax) * 100}%` }}
                />
              </div>
              <div className="w-8 shrink-0 text-right font-mono text-slate-300">
                {m.count}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
