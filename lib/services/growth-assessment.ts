/**
 * Personalised business assessment and 30-day plan (pure, deterministic,
 * no paid AI). Answers are saved after every step so the member can resume.
 */

export type AssessmentAnswers = {
  services?: string; // comma separated
  customers?: string;
  goals?: string[]; // keys from GOAL_OPTIONS
  obstacles?: string[]; // keys from OBSTACLE_OPTIONS
  desiredProjects?: string;
  missingCapabilities?: string; // comma separated
  collaboration?: "lead" | "join" | "both" | "alliance" | "unsure";
  govconInterest?: "yes" | "no" | "skip";
  aiInterest?: "yes" | "no" | "skip";
};

export const GOAL_OPTIONS: Record<string, string> = {
  bigger_projects: "Win larger projects than we can handle alone",
  new_customers: "Reach new customer segments",
  partners: "Find reliable partners or subcontractors",
  government: "Enter government contracting",
  referrals: "Grow through referrals",
  capacity: "Add capacity without hiring",
};

export const OBSTACLE_OPTIONS: Record<string, string> = {
  capacity: "Not enough capacity or staff",
  credentials: "Missing licenses, certifications or bonding",
  visibility: "Buyers do not know us",
  past_performance: "Limited past performance",
  proposals: "Proposal writing takes too long",
  cash_flow: "Cash flow between payments",
};

export const OBSTACLE_PARTNER_TYPES: Record<string, string[]> = {
  capacity: ["Subcontractors in your trade", "Staffing partners"],
  credentials: ["A lead contractor holding the required credentials", "Certified small-business partners"],
  visibility: ["Referral partners serving your target customers"],
  past_performance: ["An experienced prime to team under"],
  proposals: ["Proposal writing support"],
  cash_flow: ["A lead contractor with established payment terms"],
};

export type ProfileFacts = {
  businessName: string;
  capabilityCount: number;
  credentialCount: number;
  documentedOrVerifiedCount: number;
  expiredCredentialCount: number;
  pastProjectCount: number;
  serviceAreaCount: number;
  hasDescription: boolean;
  matchingOpportunityCount: number;
  candidatePartnerCount: number;
  activeTeamCount: number;
};

export type PlanTaskDraft = { week: number; title: string; detail: string; linkHref: string; dueInDays: number };

export type AssessmentResult = {
  strengths: string[];
  evidenceGaps: string[];
  recommendedPartnerTypes: string[];
  opportunitiesSummary: string;
  immediateAction: { title: string; href: string; why: string };
  readiness: { key: string; label: string; value: number; explanation: string }[];
  plan: PlanTaskDraft[];
  trainingLink: string | null;
};

export const ASSESSMENT_STEPS = [
  { key: "services", label: "What you sell", optional: false },
  { key: "customers", label: "Who you serve", optional: false },
  { key: "goals", label: "Your goals", optional: false },
  { key: "obstacles", label: "What is in the way", optional: true },
  { key: "projects", label: "Projects you want", optional: true },
  { key: "collaboration", label: "How you want to collaborate", optional: false },
  { key: "interests", label: "Optional interests", optional: true },
] as const;

function list(s?: string): string[] {
  return (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);
}

function pct(n: number, d: number): number {
  return d <= 0 ? 0 : Math.round((100 * Math.min(n, d)) / d);
}

export function computeAssessment(a: AssessmentAnswers, f: ProfileFacts): AssessmentResult {
  const services = list(a.services);
  const missing = list(a.missingCapabilities);
  const goals = a.goals ?? [];
  const obstacles = a.obstacles ?? [];

  const strengths: string[] = [];
  if (services.length > 0) strengths.push(`Clear offer: ${services.slice(0, 3).join(", ")}.`);
  if (f.capabilityCount >= 3) strengths.push(`${f.capabilityCount} capabilities on your profile make you findable for team gaps.`);
  if (f.documentedOrVerifiedCount > 0) strengths.push(`${f.documentedOrVerifiedCount} documented or verified credential(s).`);
  if (f.pastProjectCount > 0) strengths.push(`${f.pastProjectCount} past project(s) recorded as experience.`);
  if (a.collaboration === "lead" || a.collaboration === "both") strengths.push("Willing to lead a team, which opens larger pursuits.");
  if (strengths.length === 0) strengths.push("You have started your profile. Each item you add improves partner matching.");

  const evidenceGaps: string[] = [];
  if (f.capabilityCount === 0) evidenceGaps.push("No structured capabilities yet, so you cannot appear in team gap searches.");
  if (f.credentialCount === 0) evidenceGaps.push("No licenses or certifications listed (unknown, not confirmed absent).");
  if (f.credentialCount > 0 && f.documentedOrVerifiedCount === 0) evidenceGaps.push("All credentials are self-reported; attach documentation to strengthen them.");
  if (f.expiredCredentialCount > 0) evidenceGaps.push(`${f.expiredCredentialCount} credential(s) expired and no longer count toward team coverage.`);
  if (f.pastProjectCount === 0) evidenceGaps.push("No past projects listed; partners use these to judge experience.");
  if (f.serviceAreaCount === 0) evidenceGaps.push("No service areas listed; geographic fit is unknown.");

  const partnerTypes = new Set<string>();
  for (const o of obstacles) for (const p of OBSTACLE_PARTNER_TYPES[o] ?? []) partnerTypes.add(p);
  for (const m of missing.slice(0, 3)) partnerTypes.add(`A ${m} partner`);
  if (goals.includes("bigger_projects")) partnerTypes.add("Complementary trades for a joint bid");
  if (goals.includes("referrals")) partnerTypes.add("Referral partners serving the same customers");
  if (partnerTypes.size === 0) partnerTypes.add("Complementary businesses serving your customers");

  const opportunitiesSummary =
    f.matchingOpportunityCount > 0
      ? `${f.matchingOpportunityCount} open opportunit${f.matchingOpportunityCount === 1 ? "y matches" : "ies match"} your capabilities.`
      : "No open opportunities match your capabilities yet. Save a partner need or a search so you are alerted when one appears.";

  let immediateAction: AssessmentResult["immediateAction"];
  if (f.capabilityCount === 0) {
    immediateAction = { title: "Add your capabilities", href: "/portal/profile/capabilities", why: "Partners and team leads find you by capability." };
  } else if (f.matchingOpportunityCount > 0 && (a.collaboration === "lead" || a.collaboration === "both")) {
    immediateAction = { title: "Evaluate a matching opportunity and build a team", href: "/portal/opportunities", why: "You want to lead, and there is open work that fits." };
  } else if (a.collaboration === "join") {
    immediateAction = { title: "Find a team to join", href: "/portal/teams?view=join", why: "Teams with open roles can use your capabilities now." };
  } else if (f.candidatePartnerCount === 0) {
    immediateAction = { title: "Save a partner need", href: "/portal/growth#need", why: "There are no suitable partners in the network yet; a saved need alerts you when one joins." };
  } else {
    immediateAction = { title: "Request an introduction", href: "/portal/connections", why: "Introductions are the fastest route to a first collaboration." };
  }

  const readiness = [
    {
      key: "profile",
      label: "Profile completeness",
      value: pct((f.hasDescription ? 1 : 0) + Math.min(f.capabilityCount, 3) + (f.serviceAreaCount > 0 ? 1 : 0), 5),
      explanation: "Description, up to three capabilities, and service areas.",
    },
    {
      key: "evidence",
      label: "Evidence strength",
      value: f.credentialCount + f.pastProjectCount === 0 ? 0 : pct(f.documentedOrVerifiedCount + f.pastProjectCount, f.credentialCount + f.pastProjectCount),
      explanation: "Share of credentials and projects that are documented, verified, or recorded projects.",
    },
    {
      key: "network",
      label: "Teaming readiness",
      value: pct((a.collaboration && a.collaboration !== "unsure" ? 1 : 0) + (f.candidatePartnerCount > 0 ? 1 : 0) + (f.activeTeamCount > 0 ? 1 : 0), 3),
      explanation: "Stated collaboration preference, available partners, and active teams.",
    },
  ];

  const leadOrBoth = a.collaboration === "lead" || a.collaboration === "both" || a.collaboration === "alliance";
  const plan: PlanTaskDraft[] = [
    {
      week: 1,
      title: f.capabilityCount === 0 ? "Add at least three capabilities" : "Review and complete your capabilities",
      detail: "Use the standard capability list so team leads can find you. Add licenses and expiry dates.",
      linkHref: "/portal/profile/capabilities",
      dueInDays: 7,
    },
    {
      week: 2,
      title: "Request two introductions",
      detail: `Focus on: ${[...partnerTypes].slice(0, 2).join("; ")}.`,
      linkHref: "/portal/connections",
      dueInDays: 14,
    },
    {
      week: 3,
      title: "Evaluate one project",
      detail: a.desiredProjects ? `Look for: ${a.desiredProjects}. Review the gaps before deciding.` : "Pick one open opportunity and review the gap analysis.",
      linkHref: "/portal/opportunities",
      dueInDays: 21,
    },
    {
      week: 4,
      title: leadOrBoth ? "Assemble a team or prepare a pursuit plan" : "Apply to a team with an open role",
      detail: leadOrBoth ? "Start Build a Team from the project you evaluated and invite partners for the gaps." : "Apply where your capabilities fill a gap.",
      linkHref: leadOrBoth ? "/portal/teams/new" : "/portal/teams?view=join",
      dueInDays: 28,
    },
  ];
  if (missing.length > 0) {
    plan.splice(2, 0, {
      week: 2,
      title: `Save a partner need for ${missing[0]}`,
      detail: "Opt in to alerts so you hear when a suitable firm joins.",
      linkHref: "/portal/growth#need",
      dueInDays: 10,
    });
  }

  return {
    strengths,
    evidenceGaps,
    recommendedPartnerTypes: [...partnerTypes],
    opportunitiesSummary,
    immediateAction,
    readiness,
    plan,
    trainingLink: a.aiInterest === "yes" || obstacles.includes("proposals") ? "https://evobrandai.com/" : null,
  };
}
