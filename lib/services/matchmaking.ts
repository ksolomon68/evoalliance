import type { BusinessProfileRow } from "@/lib/types/database.types";

export type MatchCandidateInput = {
  memberId: string;
  businessName: string;
  industry: string | null;
  marketRegion: string | null;
  headline?: string | null;
  coreCapabilities: string[];
  productsServices: string[];
  partnershipInterests: string[];
  businessChallenges: string[];
  technologyNeeds: string[];
  naicsCodes: string[];
  certifications: string[];
  govconExperience: string;
  serviceAreas: string[];
  openToIntroductions: boolean;
  visibilityLevel: "public" | "members_only" | "private";
};

export type MatchExplanation = {
  factor:
    | "capability_alignment"
    | "naics_synergy"
    | "govcon_teaming"
    | "partnership_objective"
    | "geographic_alignment"
    | "industry_peer";
  reason: string;
};

export type StrategicMatchRecommendation = {
  candidate: MatchCandidateInput;
  priorityTier: "High Alignment" | "Strategic Fit" | "Regional Peer";
  explanations: MatchExplanation[];
  internalRankWeight: number; // Used strictly for deterministic ordering; never displayed as a fake percentage
};

export function parseStringArrayJson(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x).trim()).filter(Boolean);
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((x) => String(x).trim()).filter(Boolean);
      }
    } catch {
      return raw
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function normalizedOverlap(a: string[], b: string[]): string[] {
  const bLower = new Map(b.map((item) => [item.toLowerCase(), item]));
  const hits: string[] = [];
  for (const item of a) {
    const k = item.toLowerCase();
    for (const [bk, bOrig] of bLower.entries()) {
      if (bk === k || (bk.length >= 4 && k.length >= 4 && (bk.includes(k) || k.includes(bk)))) {
        if (!hits.includes(bOrig)) hits.push(bOrig);
      }
    }
  }
  return hits;
}

/**
 * Transparent, deterministic rules-based matchmaking engine.
 * Produces human-readable explanations without arbitrary or misleading compatibility scores.
 */
export function computeStrategicMatches(
  source: MatchCandidateInput,
  pool: MatchCandidateInput[],
  excludedMemberIds: Set<string> = new Set()
): StrategicMatchRecommendation[] {
  const results: StrategicMatchRecommendation[] = [];

  const sourceNeeds = [
    ...source.businessChallenges,
    ...source.technologyNeeds,
  ];
  const sourceOffers = [
    ...source.coreCapabilities,
    ...source.productsServices,
  ];

  for (const candidate of pool) {
    if (
      candidate.memberId === source.memberId ||
      excludedMemberIds.has(candidate.memberId) ||
      candidate.visibilityLevel === "private" ||
      !candidate.openToIntroductions
    ) {
      continue;
    }

    const explanations: MatchExplanation[] = [];
    let weight = 0;

    const candidateOffers = [
      ...candidate.coreCapabilities,
      ...candidate.productsServices,
    ];
    const candidateNeeds = [
      ...candidate.businessChallenges,
      ...candidate.technologyNeeds,
    ];

    // 1. Complementary capability -> source need
    const solvesMyNeed = normalizedOverlap(sourceNeeds, candidateOffers);
    if (solvesMyNeed.length > 0) {
      explanations.push({
        factor: "capability_alignment",
        reason: `Offers capabilities addressing your stated priorities: ${solvesMyNeed.slice(0, 2).join(", ")}`,
      });
      weight += 4;
    }

    // 2. Source capability -> candidate need
    const needsMyCapability = normalizedOverlap(sourceOffers, candidateNeeds);
    if (needsMyCapability.length > 0) {
      explanations.push({
        factor: "capability_alignment",
        reason: `Seeking capabilities your business provides: ${needsMyCapability.slice(0, 2).join(", ")}`,
      });
      weight += 4;
    }

    // 3. NAICS code sector or exact alignment
    const sourceNaicsPrefixes = new Set(
      source.naicsCodes.map((c) => c.replace(/\D/g, "").slice(0, 3)).filter(Boolean)
    );
    const matchingNaics = candidate.naicsCodes.filter((c) =>
      sourceNaicsPrefixes.has(c.replace(/\D/g, "").slice(0, 3))
    );
    if (matchingNaics.length > 0) {
      explanations.push({
        factor: "naics_synergy",
        reason: `Aligned NAICS sector (${matchingNaics.slice(0, 2).join(", ")}) for joint bidding or subcontracting`,
      });
      weight += 3;
    }

    // 4. Government contracting prime/sub + certification synergy
    const govActive = new Set(["exploring", "subcontractor", "prime_contractor"]);
    if (
      govActive.has(source.govconExperience) &&
      govActive.has(candidate.govconExperience) &&
      (source.govconExperience !== "exploring" || candidate.certifications.length > 0)
    ) {
      const certLabel =
        candidate.certifications.length > 0
          ? ` (${candidate.certifications.slice(0, 3).join(", ")})`
          : "";
      explanations.push({
        factor: "govcon_teaming",
        reason: `Government contracting teaming compatibility${certLabel}`,
      });
      weight += 3;
    }

    // 5. Shared partnership objectives
    const sharedPartnership = normalizedOverlap(
      source.partnershipInterests,
      candidate.partnershipInterests
    );
    if (sharedPartnership.length > 0) {
      explanations.push({
        factor: "partnership_objective",
        reason: `Shared collaboration interest: ${sharedPartnership.slice(0, 2).join(", ")}`,
      });
      weight += 2;
    }

    // 6. Geographic compatibility
    const sameMarket =
      source.marketRegion &&
      candidate.marketRegion &&
      source.marketRegion.toLowerCase() === candidate.marketRegion.toLowerCase();
    const areaOverlap = normalizedOverlap(source.serviceAreas, candidate.serviceAreas);
    if (sameMarket || areaOverlap.length > 0) {
      explanations.push({
        factor: "geographic_alignment",
        reason: `Operating in ${areaOverlap[0] || candidate.marketRegion || "Dallas-Fort Worth, TX"}`,
      });
      weight += 1;
    }

    // 7. Shared or adjacent industry
    if (
      source.industry &&
      candidate.industry &&
      source.industry.toLowerCase() === candidate.industry.toLowerCase()
    ) {
      explanations.push({
        factor: "industry_peer",
        reason: `Peer organization in ${candidate.industry}`,
      });
      weight += 1;
    }

    if (explanations.length > 0) {
      const priorityTier =
        weight >= 6
          ? "High Alignment"
          : weight >= 3
            ? "Strategic Fit"
            : "Regional Peer";

      results.push({
        candidate,
        priorityTier,
        explanations,
        internalRankWeight: weight,
      });
    }
  }

  return results.sort(
    (a, b) =>
      b.internalRankWeight - a.internalRankWeight ||
      a.candidate.businessName.localeCompare(b.candidate.businessName)
  );
}

/** Builds a matchmaking candidate from a member row and its business profile. */
export function memberToMatchCandidate(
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
