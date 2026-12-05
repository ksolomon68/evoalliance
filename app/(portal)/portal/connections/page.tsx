import { requireMember } from "@/lib/auth/session";
import { safeQuery, safeQueryOne } from "@/lib/db/mysql";
import {
  computeStrategicMatches,
  parseStringArrayJson,
  type MatchCandidateInput,
} from "@/lib/services/matchmaking";
import {
  requestBusinessConnection,
  respondToConnection,
  toggleSaveBusiness,
} from "@/app/actions/network";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { BusinessProfileRow } from "@/lib/types/database.types";

function toCandidate(
  m: { id: string; business_name: string; category: string | null; market_region?: string | null },
  bp?: BusinessProfileRow | null
): MatchCandidateInput {
  return {
    memberId: m.id,
    businessName: m.business_name,
    industry: bp?.industry ?? m.category ?? null,
    marketRegion: m.market_region ?? "Dallas-Fort Worth, TX",
    headline: bp?.headline ?? null,
    coreCapabilities: parseStringArrayJson(bp?.core_capabilities_json),
    productsServices: parseStringArrayJson(bp?.products_services_json),
    partnershipInterests: parseStringArrayJson(bp?.partnership_interests_json),
    businessChallenges: parseStringArrayJson(bp?.business_challenges_json),
    technologyNeeds: parseStringArrayJson(bp?.technology_needs_json),
    naicsCodes: parseStringArrayJson(bp?.naics_codes_json),
    certifications: parseStringArrayJson(bp?.certifications_json),
    govconExperience: bp?.govcon_experience ?? "none",
    serviceAreas: parseStringArrayJson(bp?.service_areas_json),
    openToIntroductions:
      bp?.open_to_introductions === undefined ? true : Boolean(bp.open_to_introductions),
    visibilityLevel: bp?.visibility_level ?? "members_only",
  };
}

export default async function PortalConnectionsPage() {
  const member = await requireMember();

  const [
    { row: myBp },
    { rows: allMembers },
    { rows: allProfiles },
    { rows: connections },
    { rows: savedRows },
  ] = await Promise.all([
    safeQueryOne<BusinessProfileRow>(
      "SELECT * FROM business_profiles WHERE member_id = ?",
      [member.id]
    ),
    safeQuery<{
      id: string;
      business_name: string;
      category: string | null;
      market_region?: string | null;
    }>(
      "SELECT id, business_name, category, market_region FROM members WHERE org_id = ? AND status = 'active'",
      [member.orgId]
    ),
    safeQuery<BusinessProfileRow>(
      "SELECT * FROM business_profiles WHERE org_id = ?",
      [member.orgId]
    ),
    safeQuery<{
      id: string;
      requester_member_id: string;
      recipient_member_id: string;
      connection_type: string;
      status: string;
      intro_message: string | null;
      requester_name: string;
      recipient_name: string;
    }>(
      `SELECT bc.id, bc.requester_member_id, bc.recipient_member_id, bc.connection_type, bc.status, bc.intro_message,
              m1.business_name as requester_name, m2.business_name as recipient_name
       FROM business_connections bc
       INNER JOIN members m1 ON m1.id = bc.requester_member_id
       INNER JOIN members m2 ON m2.id = bc.recipient_member_id
       WHERE bc.org_id = ? AND (bc.requester_member_id = ? OR bc.recipient_member_id = ?)
       ORDER BY bc.created_at DESC`,
      [member.orgId, member.id, member.id]
    ),
    safeQuery<{ saved_member_id: string }>(
      "SELECT saved_member_id FROM saved_businesses WHERE member_id = ? AND org_id = ?",
      [member.id, member.orgId]
    ),
  ]);

  const savedSet = new Set(savedRows.map((r) => r.saved_member_id));
  const connectedIds = new Set<string>();
  connections.forEach((c) => {
    connectedIds.add(c.requester_member_id);
    connectedIds.add(c.recipient_member_id);
  });

  const bpMap = new Map(allProfiles.map((p) => [p.member_id, p]));
  const me = toCandidate(
    {
      id: member.id,
      business_name: member.businessName,
      category: member.category,
      market_region: member.marketRegion,
    },
    myBp
  );
  const matches = computeStrategicMatches(
    me,
    allMembers.map((m) => toCandidate(m, bpMap.get(m.id))),
    connectedIds
  );

  const incomingPending = connections.filter(
    (c) => c.recipient_member_id === member.id && c.status === "pending"
  );
  const activeConnections = connections.filter((c) => c.status === "accepted");

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Strategic Matchmaking &amp; Connections
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Transparent compatibility based on complementary capabilities, NAICS alignment, certifications, and shared partnership objectives.
        </p>
      </div>

      {/* Incoming Pending Requests */}
      {incomingPending.length > 0 && (
        <Card className="border-[#22C8E5]/40">
          <h2 className="font-display text-lg font-bold text-white">
            Incoming Connection &amp; Partnership Requests ({incomingPending.length})
          </h2>
          <div className="mt-4 flex flex-col gap-3">
            {incomingPending.map((req) => (
              <div
                key={req.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-obsidian p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">
                      {req.requester_name}
                    </span>
                    <Badge tone="cyan">{req.connection_type.toUpperCase()}</Badge>
                  </div>
                  {req.intro_message && (
                    <p className="mt-1 text-xs text-slate-300">“{req.intro_message}”</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <form action={respondToConnection.bind(null, req.id, "accepted")}>
                    <Button type="submit" size="sm">
                      Accept
                    </Button>
                  </form>
                  <form action={respondToConnection.bind(null, req.id, "declined")}>
                    <Button type="submit" size="sm" variant="outline">
                      Decline
                    </Button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Suggested Strategic Matches */}
      <div className="flex flex-col gap-4">
        <h2 className="font-display text-lg font-bold text-white">
          Recommended Alliance Counterparties ({matches.length})
        </h2>

        <div className="grid gap-5 md:grid-cols-2">
          {matches.map((match) => {
            const c = match.candidate;
            const isSaved = savedSet.has(c.memberId);
            return (
              <Card key={c.memberId} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-white">
                        {c.businessName}
                      </h3>
                      {c.industry && (
                        <div className="text-xs text-[#22C8E5]">{c.industry}</div>
                      )}
                    </div>
                    <Badge tone="cyan">{match.priorityTier}</Badge>
                  </div>

                  {c.headline && (
                    <p className="mt-2 text-xs text-slate-200">{c.headline}</p>
                  )}

                  <div className="mt-3 rounded-xl border border-[#22C8E5]/20 bg-[#031120]/80 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Why This Connection Is Recommended
                    </div>
                    <ul className="mt-1.5 flex flex-col gap-1 text-xs text-[#56DAF0]">
                      {match.explanations.map((ex, i) => (
                        <li key={i}>• {ex.reason}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                  <form action={requestBusinessConnection} className="flex flex-1 gap-2">
                    <input type="hidden" name="recipientMemberId" value={c.memberId} />
                    <input
                      type="hidden"
                      name="matchReasons"
                      value={JSON.stringify(match.explanations.map((e) => e.reason))}
                    />
                    <input
                      name="introMessage"
                      placeholder="Optional note on collaboration goal..."
                      className="min-w-0 flex-1 rounded-lg border border-card-border bg-obsidian px-3 py-1.5 text-xs text-white outline-none focus:border-[#22C8E5]"
                    />
                    <Button type="submit" size="sm">
                      Connect
                    </Button>
                  </form>
                  <form action={toggleSaveBusiness.bind(null, c.memberId)}>
                    <Button type="submit" size="sm" variant="ghost">
                      {isSaved ? "★ Saved" : "☆ Save"}
                    </Button>
                  </form>
                </div>
              </Card>
            );
          })}

          {matches.length === 0 && (
            <Card className="col-span-full border-dashed border-white/20 py-10 text-center">
              <p className="text-sm font-semibold text-white">
                No additional uncontacted matches found right now.
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Expand your Core Capabilities, NAICS codes, or Partnership Interests on your Business Profile to broaden matching criteria.
              </p>
            </Card>
          )}
        </div>
      </div>

      {/* Active Strategic Connections */}
      <Card>
        <h2 className="font-display text-lg font-bold text-white">
          Active Strategic Network ({activeConnections.length})
        </h2>
        <div className="mt-4 divide-y divide-white/10">
          {activeConnections.map((conn) => {
            const peerName =
              conn.requester_member_id === member.id
                ? conn.recipient_name
                : conn.requester_name;
            return (
              <div
                key={conn.id}
                className="flex items-center justify-between py-3 text-sm"
              >
                <span className="font-semibold text-white">{peerName}</span>
                <Badge tone="green">{conn.connection_type.toUpperCase()} · ACTIVE</Badge>
              </div>
            );
          })}
          {activeConnections.length === 0 && (
            <p className="py-4 text-xs text-slate-400">
              Accepted connections and partnerships appear here.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
