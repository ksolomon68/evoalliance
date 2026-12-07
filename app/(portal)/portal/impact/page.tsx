import { requireMember } from "@/lib/auth/session";
import { safeQueryOne } from "@/lib/db/mysql";
import { ImpactValueEstimator } from "@/components/portal/ImpactValueEstimator";

export default async function PortalImpactPage() {
  const member = await requireMember();

  const [ev, conn, ref, opp, stories] = await Promise.all([
    safeQueryOne<{ cnt: number }>(
      "SELECT COUNT(*) as cnt FROM event_registrations WHERE member_id = ? AND org_id = ?",
      [member.id, member.orgId]
    ),
    safeQueryOne<{ cnt: number }>(
      "SELECT COUNT(*) as cnt FROM business_connections WHERE org_id = ? AND status = 'accepted' AND (requester_member_id = ? OR recipient_member_id = ?)",
      [member.orgId, member.id, member.id]
    ),
    safeQueryOne<{ cnt: number }>(
      "SELECT COUNT(*) as cnt FROM referrals WHERE org_id = ? AND (from_member_id = ? OR to_member_id = ?)",
      [member.orgId, member.id, member.id]
    ),
    safeQueryOne<{ cnt: number }>(
      "SELECT COUNT(*) as cnt FROM saved_opportunities WHERE member_id = ? AND org_id = ?",
      [member.id, member.orgId]
    ),
    safeQueryOne<{ cnt: number }>(
      "SELECT COUNT(*) as cnt FROM community_stories WHERE member_id = ? AND org_id = ? AND status = 'published'",
      [member.id, member.orgId]
    ),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Membership Impact &amp; Value Calculator
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Track {member.businessName}&apos;s verified Alliance participation alongside a customizable value estimator.
        </p>
      </div>

      <ImpactValueEstimator
        verifiedCounts={{
          events: Number(ev.row?.cnt ?? 0),
          connections: Number(conn.row?.cnt ?? 0),
          referrals: Number(ref.row?.cnt ?? 0),
          opportunitiesSaved: Number(opp.row?.cnt ?? 0),
          storiesPublished: Number(stories.row?.cnt ?? 0),
        }}
      />
    </div>
  );
}
