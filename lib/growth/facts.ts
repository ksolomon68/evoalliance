import "server-only";
import { query, queryOne, safeQuery } from "@/lib/db/mysql";
import { parseStringArrayJson } from "@/lib/services/matchmaking";
import { resolveCapabilities } from "@/lib/services/capabilities";
import type { ProfileFacts } from "@/lib/services/growth-assessment";
import type { CurrentMember } from "@/lib/auth/session";
import { loadTaxonomy } from "@/lib/teams/data";

/** Open, approved opportunities in the org whose listed capabilities overlap the member's. */
export async function matchingOpportunities(member: CurrentMember, capabilityIds: string[]) {
  const taxonomy = await loadTaxonomy();
  const opps = await query<{ id: string; title: string; capabilities_needed_json: unknown; closed_at: Date | null; deadline_at: Date | null; expires_at: Date | null }>(
    `SELECT o.id, o.title, o.capabilities_needed_json, d.closed_at, d.deadline_at, o.expires_at
     FROM opportunities o LEFT JOIN opportunity_details d ON d.opportunity_id = o.id
     WHERE o.org_id = ? AND o.status = 'approved'`,
    [member.orgId]
  );
  const now = Date.now();
  const mine = new Set(capabilityIds);
  return opps
    .filter((o) => !o.closed_at && !(o.deadline_at && new Date(o.deadline_at).getTime() < now) && !(o.expires_at && new Date(o.expires_at).getTime() < now))
    .map((o) => {
      const needed = resolveCapabilities(parseStringArrayJson(o.capabilities_needed_json), taxonomy).ids;
      const have = needed.filter((id) => mine.has(id));
      return { id: o.id, title: o.title, needed, have, missing: needed.filter((id) => !mine.has(id)) };
    })
    .filter((o) => o.have.length > 0);
}

export async function loadProfileFacts(member: CurrentMember): Promise<{ facts: ProfileFacts; capabilityIds: string[] }> {
  const [caps, creds, profile, partners, teams] = await Promise.all([
    query<{ capability_id: string }>("SELECT capability_id FROM business_capabilities WHERE member_id = ?", [member.id]),
    query<{ kind: string; evidence_status: string; expires_at: Date | null }>("SELECT kind, evidence_status, expires_at FROM business_credentials WHERE member_id = ?", [member.id]),
    queryOne<{ headline: string | null; service_areas_json: unknown }>("SELECT headline, service_areas_json FROM business_profiles WHERE member_id = ?", [member.id]),
    queryOne<{ n: number }>(
      `SELECT COUNT(*) AS n FROM members mb LEFT JOIN business_profiles bp ON bp.member_id = mb.id
       WHERE mb.org_id = ? AND mb.status = 'active' AND mb.id <> ?
         AND COALESCE(bp.visibility_level, 'members_only') <> 'private' AND COALESCE(bp.open_to_introductions, 1) = 1`,
      [member.orgId, member.id]
    ),
    safeQuery<{ n: number }>(
      `SELECT COUNT(*) AS n FROM team_members tm INNER JOIN team_pursuits p ON p.id = tm.pursuit_id
       WHERE tm.member_id = ? AND tm.status = 'active' AND p.status NOT IN ('awarded','not_awarded','withdrawn','completed','archived')`,
      [member.id]
    ),
  ]);
  const capabilityIds = caps.map((c) => c.capability_id);
  const now = Date.now();
  const opps = await matchingOpportunities(member, capabilityIds);
  return {
    capabilityIds,
    facts: {
      businessName: member.businessName,
      capabilityCount: capabilityIds.length,
      credentialCount: creds.filter((c) => ["license", "certification", "insurance"].includes(c.kind)).length,
      documentedOrVerifiedCount: creds.filter((c) => c.evidence_status !== "self_reported").length,
      expiredCredentialCount: creds.filter((c) => c.expires_at && new Date(c.expires_at).getTime() < now).length,
      pastProjectCount: creds.filter((c) => c.kind === "past_project").length,
      serviceAreaCount: parseStringArrayJson(profile?.service_areas_json).length,
      hasDescription: !!profile?.headline && profile.headline.length > 20,
      matchingOpportunityCount: opps.length,
      candidatePartnerCount: Number(partners?.n ?? 0),
      activeTeamCount: Number(teams.rows[0]?.n ?? 0),
    },
  };
}
