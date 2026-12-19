import "server-only";
import { query, safeQuery } from "@/lib/db/mysql";
import { parseStringArrayJson } from "@/lib/services/matchmaking";
import { resolveCapabilities, type TaxonomyEntry } from "@/lib/services/capabilities";
import { computeCoverage, type CoverageSummary } from "@/lib/services/coverage";
import type { PartnerCandidate, GapRequirement } from "@/lib/services/team-matching";

export async function loadTaxonomy(): Promise<TaxonomyEntry[]> {
  const { rows } = await safeQuery<{ id: string; label: string; sector: string; synonyms_json: unknown; is_custom: number }>(
    "SELECT id, label, sector, synonyms_json, is_custom FROM capability_taxonomy ORDER BY sector, label"
  );
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    sector: r.sector,
    synonyms: parseStringArrayJson(r.synonyms_json),
    isCustom: Number(r.is_custom) === 1,
  }));
}

type MemberRow = { id: string; business_name: string; market_region: string | null };
type ProfileRow = {
  member_id: string;
  service_areas_json: unknown;
  core_capabilities_json: unknown;
  products_services_json: unknown;
  partnership_interests_json: unknown;
  visibility_level: "public" | "members_only" | "private" | null;
  open_to_introductions: number | null;
};

/**
 * Partner candidates for the org. Disclosure is enforced here, not in the UI:
 * private businesses and businesses closed to introductions are excluded by
 * the matching filter, and credentials marked 'private' are never loaded for
 * other businesses.
 */
export async function loadPartnerCandidates(orgId: string, taxonomy: TaxonomyEntry[]): Promise<PartnerCandidate[]> {
  const [members, profiles, extras, caps, creds] = await Promise.all([
    query<MemberRow>("SELECT id, business_name, market_region FROM members WHERE org_id = ? AND status = 'active'", [orgId]),
    query<ProfileRow>(
      `SELECT member_id, service_areas_json, core_capabilities_json, products_services_json,
              partnership_interests_json, visibility_level, open_to_introductions
       FROM business_profiles WHERE org_id = ?`,
      [orgId]
    ),
    safeQuery<{
      member_id: string; locations_json: unknown; remote_available: number | null;
      availability: PartnerCandidate["availability"]; willing_to_join: number | null;
    }>("SELECT member_id, locations_json, remote_available, availability, willing_to_join FROM business_profile_extras WHERE org_id = ?", [orgId]),
    safeQuery<{ member_id: string; capability_id: string }>("SELECT member_id, capability_id FROM business_capabilities WHERE org_id = ?", [orgId]),
    safeQuery<{
      member_id: string; title: string; kind: string; capability_id: string | null;
      expires_at: Date | null; evidence_status: "self_reported" | "documented" | "verified";
    }>(
      `SELECT member_id, title, kind, capability_id, expires_at, evidence_status
       FROM business_credentials WHERE org_id = ? AND visibility IN ('members', 'teams_only')`,
      [orgId]
    ),
  ]);
  const pMap = new Map(profiles.map((p) => [p.member_id, p]));
  const xMap = new Map(extras.rows.map((x) => [x.member_id, x]));
  return members.map((m) => {
    const p = pMap.get(m.id);
    const x = xMap.get(m.id);
    const legacy = resolveCapabilities(
      [...parseStringArrayJson(p?.core_capabilities_json), ...parseStringArrayJson(p?.products_services_json)],
      taxonomy
    ).ids;
    const structured = caps.rows.filter((c) => c.member_id === m.id).map((c) => c.capability_id);
    return {
      memberId: m.id,
      businessName: m.business_name,
      capabilityIds: [...new Set([...structured, ...legacy])],
      serviceAreas: [...parseStringArrayJson(p?.service_areas_json), ...(m.market_region ? [m.market_region] : [])],
      locations: parseStringArrayJson(x?.locations_json),
      remoteAvailable: x?.remote_available === null || x?.remote_available === undefined ? null : Boolean(x.remote_available),
      availability: x?.availability ?? "unknown",
      willingToJoin: x?.willing_to_join === null || x?.willing_to_join === undefined ? null : Boolean(x.willing_to_join),
      partnershipInterests: parseStringArrayJson(p?.partnership_interests_json),
      credentials: creds.rows
        .filter((c) => c.member_id === m.id)
        .map((c) => ({ title: c.title, kind: c.kind, capabilityId: c.capability_id, expiresAt: c.expires_at, evidenceStatus: c.evidence_status })),
      visibilityLevel: p?.visibility_level ?? "members_only",
      openToIntroductions: p?.open_to_introductions === null || p?.open_to_introductions === undefined ? true : Boolean(p.open_to_introductions),
    };
  });
}

export type RequirementRow = {
  id: string;
  pursuit_id: string;
  capability_id: string | null;
  label: string;
  description: string | null;
  importance: "mandatory" | "preferred" | "optional";
  weight: string | number;
  holder_scope: "lead" | "specific" | "team";
  responsible_member_id: string | null;
  source_ref: string | null;
  needs_professional_review: number;
  suggestion_state: "manual" | "suggested" | "approved" | "rejected";
  sort_order: number;
};

export type ClaimRow = {
  id: string;
  requirement_id: string;
  member_id: string;
  status: "potential" | "partial" | "claimed" | "confirmed" | "rejected";
  evidence_note: string | null;
  credential_id: string | null;
  evidence_expires_at: Date | null;
  reviewed_by_name: string | null;
  reviewed_at: Date | null;
  business_name: string;
};

export type PursuitCoverage = {
  requirements: RequirementRow[];
  scorable: RequirementRow[];
  claims: ClaimRow[];
  activeMemberIds: string[];
  prospectIds: string[];
  summary: CoverageSummary;
};

/** Loads requirements, claims and team state and computes coverage. */
export async function loadPursuitCoverage(pursuitId: string, ownerMemberId: string): Promise<PursuitCoverage> {
  const [requirements, claims, members, prospects] = await Promise.all([
    query<RequirementRow>("SELECT * FROM team_requirements WHERE pursuit_id = ? ORDER BY sort_order, created_at", [pursuitId]),
    query<ClaimRow>(
      `SELECT c.id, c.requirement_id, c.member_id, c.status, c.evidence_note, c.credential_id,
              c.evidence_expires_at, c.reviewed_by_name, c.reviewed_at, m.business_name
       FROM team_requirement_coverage c INNER JOIN members m ON m.id = c.member_id
       WHERE c.pursuit_id = ?`,
      [pursuitId]
    ),
    query<{ member_id: string }>("SELECT member_id FROM team_members WHERE pursuit_id = ? AND status = 'active'", [pursuitId]),
    query<{ member_id: string }>(
      `SELECT member_id FROM team_shortlist WHERE pursuit_id = ? AND state <> 'dismissed'
       UNION SELECT invited_member_id FROM team_invitations
       WHERE pursuit_id = ? AND invited_member_id IS NOT NULL AND status IN ('pending','viewed')`,
      [pursuitId, pursuitId]
    ),
  ]);
  // Suggested (unapproved) and rejected suggestions are not scored.
  const scorable = requirements.filter((r) => r.suggestion_state === "manual" || r.suggestion_state === "approved");
  const activeMemberIds = members.map((m) => m.member_id);
  const prospectIds = prospects.map((p) => p.member_id).filter((id) => !activeMemberIds.includes(id));
  const summary = computeCoverage(
    scorable.map((r) => ({
      id: r.id,
      label: r.label,
      importance: r.importance,
      weight: Number(r.weight),
      holderScope: r.holder_scope,
      responsibleMemberId: r.responsible_member_id,
    })),
    claims.map((c) => ({
      requirementId: c.requirement_id,
      memberId: c.member_id,
      status: c.status,
      evidenceExpiresAt: c.evidence_expires_at,
      reviewedBy: c.reviewed_by_name,
    })),
    { ownerMemberId, activeMemberIds, prospectMemberIds: prospectIds }
  );
  return { requirements, scorable, claims, activeMemberIds, prospectIds, summary };
}

export function toGapRequirements(cov: PursuitCoverage): GapRequirement[] {
  return cov.scorable.map((r) => ({
    id: r.id,
    label: r.label,
    capabilityId: r.capability_id,
    importance: r.importance,
    weight: Number(r.weight) || 1,
    holderScope: r.holder_scope,
    confirmed: cov.summary.requirements.find((x) => x.requirementId === r.id)?.state === "confirmed",
  }));
}
