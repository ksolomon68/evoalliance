import { evogovconUrl } from "@/lib/ecosystem/evogovcon";

export type BoltPillarAction = {
  pillar: "CONNECT" | "COMPETE" | "EVOLVE" | "EXECUTE";
  division: "EVOALLIANCE" | "EVOGOVCON" | "EVOBRAND AI" | "EVOCORE";
  headline: string;
  rationale: string;
  actionLabel: string;
  actionUrl: string;
  external?: boolean;
};

export type BoltGroundedContext = {
  businessName: string;
  industry: string | null;
  completenessScore: number;
  missingProfileSteps: string[];
  matchedPeerNames: string[];
  activeOpportunityTitles: string[];
  govconExperience: string;
  aiReadinessLevel: string;
  consents: Record<string, boolean>;
};

export type BoltConciergeResponse = {
  mode: "deterministic";
  summary: string;
  recommendations: BoltPillarAction[];
};

/**
 * Modular, RBAC-scoped Bolt Concierge recommendation synthesizer.
 * Operates strictly on verified member context and deterministic routing rules — never fabricates AI claims.
 */
export function buildBoltRecommendations(
  prompt: string,
  ctx: BoltGroundedContext
): BoltConciergeResponse {
  const q = prompt.toLowerCase();
  const wantsGovCon =
    q.includes("government") ||
    q.includes("contract") ||
    q.includes("govcon") ||
    q.includes("procurement") ||
    q.includes("rfp") ||
    q.includes("municipal") ||
    q.includes("construction") ||
    ctx.govconExperience !== "none";

  const wantsAutomation =
    q.includes("admin") ||
    q.includes("workload") ||
    q.includes("automat") ||
    q.includes("software") ||
    q.includes("workflow") ||
    q.includes("efficiency") ||
    q.includes("crm");

  const wantsAiTraining =
    q.includes("ai") ||
    q.includes("train") ||
    q.includes("governance") ||
    q.includes("readiness") ||
    ctx.aiReadinessLevel === "unassessed" ||
    ctx.aiReadinessLevel === "exploring";

  const recommendations: BoltPillarAction[] = [];

  // 1. CONNECT | EVOALLIANCE (Always grounded in actual Hub state)
  if (ctx.completenessScore < 70 && ctx.missingProfileSteps.length > 0) {
    recommendations.push({
      pillar: "CONNECT",
      division: "EVOALLIANCE",
      headline: `Strengthen ${ctx.businessName}'s Matchmaking Signal (${ctx.completenessScore}% Complete)`,
      rationale: `Next high-impact step: ${ctx.missingProfileSteps[0]}. Completing structured capabilities and NAICS codes unlocks higher-precision introductions.`,
      actionLabel: "Update Business Profile",
      actionUrl: "/portal/profile",
    });
  } else if (ctx.matchedPeerNames.length > 0) {
    recommendations.push({
      pillar: "CONNECT",
      division: "EVOALLIANCE",
      headline: "Initiate Explainable Strategic Introductions",
      rationale: `Verified counterparties currently aligned with your profile include: ${ctx.matchedPeerNames.slice(0, 3).join(", ")}.`,
      actionLabel: "Review Matches",
      actionUrl: "/portal/connections",
    });
  } else {
    recommendations.push({
      pillar: "CONNECT",
      division: "EVOALLIANCE",
      headline: "Publish or Bookmark Active Opportunities",
      rationale:
        ctx.activeOpportunityTitles.length > 0
          ? `Active Opportunity Center listings available now: ${ctx.activeOpportunityTitles.slice(0, 2).join("; ")}.`
          : "Post a partnership, subcontracting, or supplier requirement in the Opportunity Center to attract aligned DFW and national peers.",
      actionLabel: "Open Opportunity Center",
      actionUrl: "/portal/opportunities",
    });
  }

  // 2. COMPETE | EVOGOVCON
  if (wantsGovCon) {
    recommendations.push({
      pillar: "COMPETE",
      division: "EVOGOVCON",
      headline: "Accelerate Government Contracting & Teaming Readiness",
      rationale:
        "Ensure NAICS codes, certifications (HUB, 8(a), WOSB, SDVOSB, MBE), and your Capability Statement are populated on EVOALLIANCE for prime-sub teaming, then use EVOGOVCON for live solicitation intelligence.",
      actionLabel: "Open EVOGOVCON",
      actionUrl: evogovconUrl("bolt_concierge"),
      external: true,
    });
  }

  // 3. EVOLVE | EVOBRAND AI
  if (wantsAiTraining || wantsAutomation) {
    recommendations.push({
      pillar: "EVOLVE",
      division: "EVOBRAND AI",
      headline: "Build Executive AI Governance & Team Implementation Fluency",
      rationale: `Current AI maturity stage: "${ctx.aiReadinessLevel.replace("_", " ")}". EVOBRAND AI provides structured executive training and governance frameworks before scaling tools.`,
      actionLabel: "Explore EVOBRAND AI",
      actionUrl: "https://evobrandai.com/",
      external: true,
    });
  }

  // 4. EXECUTE | EVOCORE
  if (wantsAutomation) {
    recommendations.push({
      pillar: "EXECUTE",
      division: "EVOCORE",
      headline: "Reduce Administrative Overhead via Intelligent Automation",
      rationale:
        "EVOCORE designs custom AI agents, proposal/estimating intake pipelines, compliance trackers, and system integrations to eliminate repetitive operational bottlenecks.",
      actionLabel: "Request EVOCORE Architecture Brief",
      actionUrl: "/contact?topic=evocore",
    });
  }

  return {
    mode: "deterministic",
    summary: `Bolt Guided Intelligence analyzed your objective alongside ${ctx.businessName}'s authorized EVOALLIANCE profile (${ctx.completenessScore}% complete) and prepared ${recommendations.length} cross-ecosystem actions:`,
    recommendations,
  };
}
