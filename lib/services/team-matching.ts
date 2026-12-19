/**
 * Deterministic partner scoring for team gaps (pure; see docs/MATCHING-AND-COVERAGE.md).
 *
 * Pipeline:
 * 1. Eligibility filter BEFORE ranking: hidden (private / closed to
 *    introductions), dismissed, already on the team, or the viewer itself.
 * 2. Factor scores in [0,1], or "unknown" (no data) or "n/a" (factor does
 *    not apply to this pursuit).
 * 3. n/a factors are removed and the remaining weights renormalised to 100.
 *    Unknown factors stay in the denominator and score 0, so sparse profiles
 *    are never rewarded for missing data.
 * 4. Evidence completeness = known applicable weight ÷ applicable weight,
 *    shown next to fit.
 * 5. Tie-break: higher incremental coverage, then evidence completeness,
 *    then business name, then id.
 * Never ranks on personal characteristics or popularity.
 */

export type FactorKey =
  | "coverage"
  | "experience"
  | "geography"
  | "certifications"
  | "availability"
  | "strategic"
  | "verification";

export const DEFAULT_FACTOR_WEIGHTS: Record<FactorKey, number> = {
  coverage: 35,
  experience: 15,
  geography: 15,
  certifications: 15,
  availability: 10,
  strategic: 5,
  verification: 5,
};

export const FACTOR_LABELS: Record<FactorKey, string> = {
  coverage: "Additional coverage of missing capabilities",
  experience: "Relevant experience",
  geography: "Geographic fit",
  certifications: "Applicable certifications",
  availability: "Availability and capacity",
  strategic: "Strategic alignment",
  verification: "Verification",
};

export type CandidateCredential = {
  title: string;
  kind: string;
  capabilityId?: string | null;
  expiresAt?: string | Date | null;
  evidenceStatus: "self_reported" | "documented" | "verified";
};

export type PartnerCandidate = {
  memberId: string;
  businessName: string;
  capabilityIds: string[];
  serviceAreas: string[];
  locations: string[];
  remoteAvailable: boolean | null;
  availability: "available_now" | "limited" | "booked" | "unknown";
  willingToJoin: boolean | null;
  partnershipInterests: string[];
  credentials: CandidateCredential[];
  visibilityLevel: "public" | "members_only" | "private";
  openToIntroductions: boolean;
};

export type GapRequirement = {
  id: string;
  label: string;
  capabilityId: string | null;
  importance: "mandatory" | "preferred" | "optional";
  weight: number;
  holderScope: "lead" | "specific" | "team";
  /** True when already confirmed on the team. */
  confirmed: boolean;
};

export type PursuitContext = {
  ownerMemberId: string;
  location: string | null;
  remoteOk?: boolean;
  /** Qualification keywords (certifications/licenses) the pursuit needs. */
  qualifications: string[];
  requirements: GapRequirement[];
  teamMemberIds: string[];
  dismissedMemberIds: string[];
  viewerMemberId: string;
};

export type FactorResult = {
  key: FactorKey;
  label: string;
  weight: number;
  value: number | "unknown" | "n/a";
  explanation: string;
};

export type PartnerScore = {
  candidate: PartnerCandidate;
  fit: number; // 0..100, one decimal
  evidenceCompleteness: number; // 0..100
  incrementalCoverage: number; // weight of open applicable requirements the candidate could cover
  coversRequirementIds: string[];
  factors: FactorResult[];
  openQuestions: string[];
  disqualifiers: string[];
};

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function textMatch(a: string, b: string): boolean {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  return x === y || (x.length >= 3 && y.includes(x)) || (y.length >= 3 && x.includes(y));
}

function isExpired(c: CandidateCredential, now: Date): boolean {
  if (!c.expiresAt) return false;
  const d = c.expiresAt instanceof Date ? c.expiresAt : new Date(c.expiresAt);
  return !Number.isNaN(d.getTime()) && d.getTime() < now.getTime();
}

export function isEligibleCandidate(c: PartnerCandidate, ctx: PursuitContext): boolean {
  if (c.memberId === ctx.viewerMemberId || c.memberId === ctx.ownerMemberId) return false;
  if (ctx.teamMemberIds.includes(c.memberId)) return false;
  if (ctx.dismissedMemberIds.includes(c.memberId)) return false;
  if (c.visibilityLevel === "private" || !c.openToIntroductions) return false;
  return true;
}

export function scorePartner(
  c: PartnerCandidate,
  ctx: PursuitContext,
  weights: Record<FactorKey, number> = DEFAULT_FACTOR_WEIGHTS,
  now: Date = new Date()
): PartnerScore {
  const openReqs = ctx.requirements.filter(
    (r) => !r.confirmed && r.importance !== "optional" && r.capabilityId
  );
  const openWeight = openReqs.reduce((s, r) => s + r.weight, 0);
  const covers = openReqs.filter(
    (r) => r.capabilityId && c.capabilityIds.includes(r.capabilityId) && r.holderScope !== "lead"
  );
  const leadOnly = openReqs.filter(
    (r) => r.capabilityId && c.capabilityIds.includes(r.capabilityId) && r.holderScope === "lead"
  );
  const incremental = covers.reduce((s, r) => s + r.weight, 0);
  const factors: FactorResult[] = [];
  const openQuestions: string[] = [];
  const disqualifiers: string[] = [];

  // Coverage
  factors.push({
    key: "coverage",
    label: FACTOR_LABELS.coverage,
    weight: weights.coverage,
    value: openWeight > 0 ? incremental / openWeight : "n/a",
    explanation:
      openWeight === 0
        ? "No open capability gaps to fill."
        : covers.length > 0
          ? `Lists ${covers.map((r) => r.label).join(", ")} (${covers.length} of ${openReqs.length} open gaps).`
          : "Lists none of the open gap capabilities.",
  });
  if (leadOnly.length > 0) {
    disqualifiers.push(
      `${leadOnly.map((r) => r.label).join(", ")} must be held by the lead business, so this firm cannot cover it.`
    );
  }

  // Experience: past projects / capabilities with relevant capability ids
  const gapCaps = new Set(openReqs.map((r) => r.capabilityId as string));
  const projects = c.credentials.filter((x) => x.kind === "past_project");
  const relevantProjects = projects.filter((p) => p.capabilityId && gapCaps.has(p.capabilityId));
  factors.push({
    key: "experience",
    label: FACTOR_LABELS.experience,
    weight: weights.experience,
    value: gapCaps.size === 0 ? "n/a" : projects.length === 0 ? "unknown" : Math.min(1, relevantProjects.length / 2),
    explanation:
      gapCaps.size === 0
        ? "No gap capabilities to compare."
        : projects.length === 0
          ? "No past projects listed."
          : `${relevantProjects.length} relevant past project(s) of ${projects.length} listed.`,
  });
  if (gapCaps.size > 0 && projects.length === 0) openQuestions.push("Ask for comparable past projects.");

  // Geography
  const places = [...c.serviceAreas, ...c.locations];
  let geo: FactorResult["value"];
  let geoText: string;
  if (!ctx.location) {
    geo = "n/a";
    geoText = "Pursuit has no location.";
  } else if (places.length === 0 && c.remoteAvailable === null) {
    geo = "unknown";
    geoText = "No service areas listed.";
    openQuestions.push("Confirm the firm can work in " + ctx.location + ".");
  } else if (places.some((p) => textMatch(p, ctx.location as string))) {
    geo = 1;
    geoText = `Serves ${ctx.location}.`;
  } else if (ctx.remoteOk && c.remoteAvailable) {
    geo = 0.75;
    geoText = "Works remotely; remote delivery is acceptable.";
  } else {
    geo = 0;
    geoText = `Listed areas (${places.slice(0, 3).join(", ") || "none"}) do not include ${ctx.location}.`;
  }
  factors.push({ key: "geography", label: FACTOR_LABELS.geography, weight: weights.geography, value: geo, explanation: geoText });

  // Certifications
  const certs = c.credentials.filter((x) => ["license", "certification", "insurance"].includes(x.kind));
  let certValue: FactorResult["value"] = "n/a";
  let certText = "No qualifications specified for this pursuit.";
  if (ctx.qualifications.length > 0) {
    const held: string[] = [];
    const expired: string[] = [];
    for (const q of ctx.qualifications) {
      const match = certs.filter((x) => textMatch(q, x.title));
      if (match.some((m) => !isExpired(m, now))) held.push(q);
      else if (match.length > 0) expired.push(q);
    }
    if (certs.length === 0) {
      certValue = "unknown";
      certText = "No credentials listed.";
      openQuestions.push(`Ask whether they hold: ${ctx.qualifications.join(", ")}.`);
    } else {
      certValue = held.length / ctx.qualifications.length;
      certText = held.length > 0 ? `Holds ${held.join(", ")}.` : "Holds none of the listed qualifications.";
      const missing = ctx.qualifications.filter((q) => !held.includes(q) && !expired.includes(q));
      if (missing.length > 0) openQuestions.push(`Not listed: ${missing.join(", ")}.`);
    }
    if (expired.length > 0) disqualifiers.push(`Expired credential: ${expired.join(", ")}.`);
  }
  factors.push({ key: "certifications", label: FACTOR_LABELS.certifications, weight: weights.certifications, value: certValue, explanation: certText });

  // A license/certification for a gap capability that has lapsed must stay
  // visible even when the pursuit lists no named qualifications.
  for (const capId of gapCaps) {
    const forCap = certs.filter((x) => x.capabilityId === capId);
    if (forCap.length > 0 && forCap.every((x) => isExpired(x, now))) {
      const msg = `Expired credential: ${forCap.map((x) => x.title).join(", ")}.`;
      if (!disqualifiers.includes(msg)) disqualifiers.push(msg);
    }
  }

  // Availability
  const availMap = { available_now: 1, limited: 0.5, booked: 0 } as const;
  factors.push({
    key: "availability",
    label: FACTOR_LABELS.availability,
    weight: weights.availability,
    value: c.availability === "unknown" ? "unknown" : availMap[c.availability],
    explanation: c.availability === "unknown" ? "Availability not stated." : `Availability: ${c.availability.replace("_", " ")}.`,
  });
  if (c.availability === "booked") disqualifiers.push("Reports being fully booked.");

  // Strategic alignment
  let strat: FactorResult["value"];
  if (c.willingToJoin === null) {
    strat = "unknown";
    openQuestions.push("Confirm interest in joining teams.");
  } else strat = c.willingToJoin ? 1 : 0;
  if (c.willingToJoin === false) disqualifiers.push("Profile says the firm is not looking to join teams.");
  factors.push({
    key: "strategic",
    label: FACTOR_LABELS.strategic,
    weight: weights.strategic,
    value: strat,
    explanation: c.willingToJoin === null ? "Teaming interest not stated." : c.willingToJoin ? "Open to joining teams." : "Not open to joining teams.",
  });

  // Verification of relevant evidence
  const relevantEvidence = c.credentials.filter(
    (x) => (x.capabilityId && gapCaps.has(x.capabilityId)) || ctx.qualifications.some((q) => textMatch(q, x.title))
  );
  // Expired evidence earns no verification credit.
  const evScore = (x: CandidateCredential) =>
    isExpired(x, now) ? 0 : x.evidenceStatus === "verified" ? 1 : x.evidenceStatus === "documented" ? 0.5 : 0;
  factors.push({
    key: "verification",
    label: FACTOR_LABELS.verification,
    weight: weights.verification,
    value:
      relevantEvidence.length === 0
        ? "unknown"
        : relevantEvidence.reduce((s, x) => s + evScore(x), 0) / relevantEvidence.length,
    explanation:
      relevantEvidence.length === 0
        ? "No relevant evidence on file."
        : `${relevantEvidence.filter((x) => x.evidenceStatus === "verified").length} verified, ${relevantEvidence.filter((x) => x.evidenceStatus === "documented").length} documented, ${relevantEvidence.filter((x) => x.evidenceStatus === "self_reported").length} self-reported.`,
  });

  const applicable = factors.filter((f) => f.value !== "n/a");
  const applicableWeight = applicable.reduce((s, f) => s + f.weight, 0);
  const knownWeight = applicable.filter((f) => f.value !== "unknown").reduce((s, f) => s + f.weight, 0);
  const earned = applicable.reduce((s, f) => s + (typeof f.value === "number" ? f.value * f.weight : 0), 0);

  return {
    candidate: c,
    fit: applicableWeight > 0 ? Math.round((1000 * earned) / applicableWeight) / 10 : 0,
    evidenceCompleteness: applicableWeight > 0 ? Math.round((1000 * knownWeight) / applicableWeight) / 10 : 0,
    incrementalCoverage: incremental,
    coversRequirementIds: covers.map((r) => r.id),
    factors,
    openQuestions,
    disqualifiers,
  };
}

/**
 * Ranks eligible candidates. When `requirementId` is given, only candidates
 * that list that requirement's capability are returned (gap-specific search).
 * Candidates covering nothing are excluded: no invented matches.
 */
export function rankPartners(
  candidates: PartnerCandidate[],
  ctx: PursuitContext,
  options: { requirementId?: string; weights?: Record<FactorKey, number>; now?: Date; limit?: number } = {}
): PartnerScore[] {
  const target = options.requirementId
    ? ctx.requirements.find((r) => r.id === options.requirementId) ?? null
    : null;
  return candidates
    .filter((c) => isEligibleCandidate(c, ctx))
    .filter((c) => (target ? !!target.capabilityId && c.capabilityIds.includes(target.capabilityId) : true))
    .map((c) => scorePartner(c, ctx, options.weights, options.now))
    .filter((s) => (target ? true : s.incrementalCoverage > 0))
    .sort(
      (a, b) =>
        b.fit - a.fit ||
        b.incrementalCoverage - a.incrementalCoverage ||
        b.evidenceCompleteness - a.evidenceCompleteness ||
        a.candidate.businessName.localeCompare(b.candidate.businessName) ||
        a.candidate.memberId.localeCompare(b.candidate.memberId)
    )
    .slice(0, options.limit ?? 25);
}
