/**
 * Team requirement coverage.
 *
 * Pure and deterministic: no database or framework imports, so it is unit
 * tested directly (tests/coverage.test.mjs).
 *
 * Rules (from the product brief):
 * - Confirmed coverage = 100 × Σ confirmed applicable weights ÷ Σ applicable weights.
 * - Applicable = mandatory + preferred. Optional items are reported separately.
 * - A requirement counts once, however many partners cover it.
 * - Only coverage claimed by an ACTIVE team member (accepted, not removed),
 *   explicitly confirmed by a reviewer, and not expired counts as confirmed.
 * - An invitation alone never changes confirmed coverage. Shortlisted or
 *   invited firms only contribute to "possible" coverage, shown separately.
 * - holder_scope 'lead' can only be confirmed by the lead (owner) business;
 *   'specific' only by the named responsible business.
 * - No scorable requirements → "Assessment pending" (score = null).
 */

export type Importance = "mandatory" | "preferred" | "optional";
export type HolderScope = "lead" | "specific" | "team";
export type ClaimStatus = "potential" | "partial" | "claimed" | "confirmed" | "rejected";

export type RequirementInput = {
  id: string;
  label: string;
  importance: Importance;
  weight?: number | null;
  holderScope?: HolderScope;
  responsibleMemberId?: string | null;
};

export type CoverageClaimInput = {
  requirementId: string;
  memberId: string;
  status: ClaimStatus;
  evidenceExpiresAt?: string | Date | null;
  reviewedBy?: string | null;
  evidenceNote?: string | null;
};

export type CoverageContext = {
  ownerMemberId: string;
  /** Businesses whose team membership is currently active (accepted). */
  activeMemberIds: string[];
  /** Businesses shortlisted or invited but not (yet) accepted. */
  prospectMemberIds?: string[];
  /** Potential coverage offered by prospects: requirementId → memberIds. */
  prospectCoverage?: Record<string, string[]>;
  now?: Date;
};

export type RequirementState = "confirmed" | "partial" | "potential" | "unknown" | "missing";

export type RequirementCoverage = {
  requirementId: string;
  label: string;
  importance: Importance;
  weight: number;
  state: RequirementState;
  confirmedBy: string[];
  partialBy: string[];
  pendingReviewBy: string[];
  possibleBy: string[];
  expiredBy: string[];
  /** Why a claim did not count, e.g. holder scope mismatch. */
  notes: string[];
};

export type CoverageSummary = {
  /** Null when no scorable (mandatory/preferred) requirements exist. */
  confirmedScore: number | null;
  /** Confirmed + prospects' potential coverage, for planning only. */
  possibleScore: number | null;
  label: string;
  totalApplicableWeight: number;
  confirmedWeight: number;
  possibleWeight: number;
  mandatoryGaps: RequirementCoverage[];
  optional: { total: number; confirmed: number };
  byState: Record<RequirementState, RequirementCoverage[]>;
  requirements: RequirementCoverage[];
};

function toDate(v: string | Date | null | undefined): Date | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function normWeight(w: number | null | undefined): number {
  const n = Number(w);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** Rounds to one decimal place (33.333 → 33.3). */
export function roundPct(n: number): number {
  return Math.round(n * 10) / 10;
}

function holderAllows(req: RequirementInput, memberId: string, ownerId: string): boolean {
  const scope = req.holderScope ?? "team";
  if (scope === "lead") return memberId === ownerId;
  if (scope === "specific") return !!req.responsibleMemberId && memberId === req.responsibleMemberId;
  return true;
}

export function computeCoverage(
  requirements: RequirementInput[],
  claims: CoverageClaimInput[],
  ctx: CoverageContext
): CoverageSummary {
  const now = ctx.now ?? new Date();
  const active = new Set([ctx.ownerMemberId, ...ctx.activeMemberIds]);
  const prospects = new Set(ctx.prospectMemberIds ?? []);

  const perReq: RequirementCoverage[] = requirements.map((req) => {
    const rc: RequirementCoverage = {
      requirementId: req.id,
      label: req.label,
      importance: req.importance,
      weight: normWeight(req.weight),
      state: "missing",
      confirmedBy: [],
      partialBy: [],
      pendingReviewBy: [],
      possibleBy: [],
      expiredBy: [],
      notes: [],
    };

    for (const c of claims) {
      if (c.requirementId !== req.id || c.status === "rejected") continue;

      const isActive = active.has(c.memberId);
      if (!isActive) {
        // Former members and non-members never count as confirmed.
        if (prospects.has(c.memberId) && !rc.possibleBy.includes(c.memberId)) {
          rc.possibleBy.push(c.memberId);
        }
        continue;
      }
      if (!holderAllows(req, c.memberId, ctx.ownerMemberId)) {
        rc.notes.push(
          req.holderScope === "lead"
            ? "Must be held by the lead business."
            : "Must be held by the named responsible business."
        );
        continue;
      }
      const exp = toDate(c.evidenceExpiresAt);
      if (exp && exp.getTime() < now.getTime()) {
        rc.expiredBy.push(c.memberId);
        continue;
      }
      if (c.status === "confirmed") rc.confirmedBy.push(c.memberId);
      else if (c.status === "partial") rc.partialBy.push(c.memberId);
      else rc.pendingReviewBy.push(c.memberId); // claimed / potential awaiting review
    }

    for (const m of ctx.prospectCoverage?.[req.id] ?? []) {
      if (!active.has(m) && !rc.possibleBy.includes(m)) rc.possibleBy.push(m);
    }

    if (rc.confirmedBy.length > 0) rc.state = "confirmed";
    else if (rc.partialBy.length > 0) rc.state = "partial";
    else if (rc.pendingReviewBy.length > 0 || rc.possibleBy.length > 0) rc.state = "potential";
    else if (rc.expiredBy.length > 0) rc.state = "unknown";
    else rc.state = "missing";
    rc.notes = [...new Set(rc.notes)];
    if (rc.expiredBy.length > 0) rc.notes.push("Evidence has expired and needs renewal.");
    return rc;
  });

  const applicable = perReq.filter((r) => r.importance !== "optional");
  const optional = perReq.filter((r) => r.importance === "optional");
  const totalApplicableWeight = applicable.reduce((s, r) => s + r.weight, 0);
  // Each requirement contributes its weight at most once.
  const confirmedWeight = applicable
    .filter((r) => r.state === "confirmed")
    .reduce((s, r) => s + r.weight, 0);
  const possibleWeight = applicable
    .filter((r) => r.state === "confirmed" || r.possibleBy.length > 0 || r.pendingReviewBy.length > 0)
    .reduce((s, r) => s + r.weight, 0);

  const confirmedScore =
    totalApplicableWeight > 0 ? roundPct((100 * confirmedWeight) / totalApplicableWeight) : null;
  const possibleScore =
    totalApplicableWeight > 0 ? roundPct((100 * possibleWeight) / totalApplicableWeight) : null;

  const byState: Record<RequirementState, RequirementCoverage[]> = {
    confirmed: [],
    partial: [],
    potential: [],
    unknown: [],
    missing: [],
  };
  for (const r of perReq) byState[r.state].push(r);

  return {
    confirmedScore,
    possibleScore,
    label: confirmedScore === null ? "Assessment pending" : `${confirmedScore}% confirmed`,
    totalApplicableWeight,
    confirmedWeight,
    possibleWeight,
    mandatoryGaps: perReq.filter((r) => r.importance === "mandatory" && r.state !== "confirmed"),
    optional: {
      total: optional.length,
      confirmed: optional.filter((r) => r.state === "confirmed").length,
    },
    byState,
    requirements: perReq,
  };
}
