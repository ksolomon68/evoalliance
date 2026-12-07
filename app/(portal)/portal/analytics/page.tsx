import { requireMember } from "@/lib/auth/session";
import { safeQuery, safeQueryOne } from "@/lib/db/mysql";
import { PersonalAnalyticsClient } from "@/components/portal/PersonalAnalyticsClient";

export default async function PortalPersonalAnalyticsPage() {
  const member = await requireMember();

  const [{ rows: events }, { row: connCount }] = await Promise.all([
    safeQuery<{ event_kind: string; event_day: string | Date }>(
      "SELECT event_kind, event_day FROM profile_engagement_events WHERE target_member_id = ? AND org_id = ? ORDER BY event_day DESC LIMIT 500",
      [member.id, member.orgId]
    ),
    safeQueryOne<{ cnt: number }>(
      "SELECT COUNT(*) as cnt FROM business_connections WHERE recipient_member_id = ? AND org_id = ?",
      [member.id, member.orgId]
    ),
  ]);

  const normalized = events.map((e) => ({
    event_kind: e.event_kind,
    event_day:
      e.event_day instanceof Date
        ? e.event_day.toISOString().slice(0, 10)
        : String(e.event_day).slice(0, 10),
  }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Personal Profile Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Track {member.businessName}&apos;s directory visibility and profile engagement across EVOALLIANCE.
        </p>
      </div>

      <PersonalAnalyticsClient
        businessName={member.businessName}
        events={normalized}
        connectionsCount={Number(connCount?.cnt ?? 0)}
      />
    </div>
  );
}
