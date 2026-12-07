import type { MatchCandidateInput } from "@/lib/services/matchmaking";

export type TeamingOpportunityInput = {
  naicsCodes: string[];
  capabilitiesNeeded: string[];
};

export type TeamingPartnerMatch = {
  candidate: MatchCandidateInput;
  reasons: string[];
  /** Used only for ordering; never displayed as a score. */
  weight: number;
};

const GOVCON_LABELS: Record<string, string> = {
  prime_contractor: "Experienced prime contractor",
  subcontractor: "Experienced government subcontractor",
};

function digits(code: string): string {
  return code.replace(/\D/g, "");
}

function norm(s: string): string {
  return s.trim().toLowerCase();
}

/**
 * Ranks Alliance members as teaming partners for one opportunity, using the
 * opportunity's NAICS codes and required capabilities. Members who are
 * private or closed to introductions are never suggested, nor is the viewer.
 *
 * Opportunities with no NAICS codes or capabilities fall back to members with
 * active government contracting experience, so the list is never empty for
 * a member with GovCon-ready peers.
 */
export function findTeamingPartners(
  opportunity: TeamingOpportunityInput,
  candidates: MatchCandidateInput[],
  options: { excludeMemberIds?: string[]; limit?: number } = {}
): TeamingPartnerMatch[] {
  const exclude = new Set(options.excludeMemberIds ?? []);
  const limit = options.limit ?? 12;

  const oppExact = new Set(opportunity.naicsCodes.map(digits).filter(Boolean));
  const oppSectors = new Set([...oppExact].map((c) => c.slice(0, 3)));
  const needs = opportunity.capabilitiesNeeded
    .map((label) => ({ label: label.trim(), key: norm(label) }))
    .filter((n) => n.key);
  const hasCriteria = oppExact.size > 0 || needs.length > 0;

  const results: TeamingPartnerMatch[] = [];

  for (const candidate of candidates) {
    if (exclude.has(candidate.memberId)) continue;
    if (candidate.visibilityLevel === "private" || !candidate.openToIntroductions) continue;

    const reasons: string[] = [];
    let weight = 0;
    let relevant = false;

    const candidateCodes = candidate.naicsCodes.filter((c) => digits(c));
    const exact = candidateCodes.filter((c) => oppExact.has(digits(c)));
    const sector = candidateCodes.filter(
      (c) => !oppExact.has(digits(c)) && oppSectors.has(digits(c).slice(0, 3))
    );
    if (exact.length > 0) {
      reasons.push(`Registered under the same NAICS code (${exact.slice(0, 3).join(", ")})`);
      weight += 5 * Math.min(exact.length, 3);
      relevant = true;
    } else if (sector.length > 0) {
      reasons.push(`Works in the same NAICS sector (${sector.slice(0, 3).join(", ")})`);
      weight += 2;
      relevant = true;
    }

    const offered = [...candidate.coreCapabilities, ...candidate.productsServices]
      .map(norm)
      .filter(Boolean);
    const covered = needs.filter((need) =>
      offered.some((o) => o.includes(need.key) || need.key.includes(o))
    );
    if (covered.length > 0) {
      reasons.push(
        `Offers required capabilities: ${covered.slice(0, 3).map((n) => n.label).join(", ")}`
      );
      weight += 3 * Math.min(covered.length, 3);
      relevant = true;
    }

    const govcon = GOVCON_LABELS[candidate.govconExperience];
    if (govcon) {
      reasons.push(govcon);
      weight += 1;
      if (!hasCriteria) relevant = true;
    }

    if (candidate.certifications.length > 0) {
      reasons.push(`Certifications: ${candidate.certifications.slice(0, 3).join(", ")}`);
      weight += 1;
    }

    if (relevant) results.push({ candidate, reasons, weight });
  }

  return results
    .sort(
      (a, b) =>
        b.weight - a.weight ||
        a.candidate.businessName.localeCompare(b.candidate.businessName)
    )
    .slice(0, limit);
}
