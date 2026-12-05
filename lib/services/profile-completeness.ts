import { parseStringArrayJson } from "./matchmaking";

export type ProfileCompletenessInput = {
  businessName?: string | null;
  contactName?: string | null;
  email?: string | null;
  description?: string | null;
  websiteUrl?: string | null;
  industry?: string | null;
  businessSize?: string | null;
  yearsInBusiness?: number | null;
  serviceAreas?: unknown;
  coreCapabilities?: unknown;
  productsServices?: unknown;
  targetCustomers?: unknown;
  partnershipInterests?: unknown;
  naicsCodes?: unknown;
  certifications?: unknown;
  aiReadinessLevel?: string | null;
};

export function evaluateProfileCompleteness(input: ProfileCompletenessInput): {
  score: number;
  missingActions: string[];
} {
  const checks: { ok: boolean; weight: number; prompt: string }[] = [
    {
      ok: Boolean(input.businessName && input.contactName && input.email),
      weight: 15,
      prompt: "Verify primary executive contact details",
    },
    {
      ok: Boolean(input.description && input.description.trim().length >= 30),
      weight: 15,
      prompt: "Add an executive company overview (30+ characters)",
    },
    {
      ok: Boolean(input.industry && input.businessSize),
      weight: 10,
      prompt: "Specify your industry classification and company size",
    },
    {
      ok: Boolean(input.websiteUrl),
      weight: 5,
      prompt: "Add your corporate website URL",
    },
    {
      ok: parseStringArrayJson(input.coreCapabilities).length > 0,
      weight: 15,
      prompt: "List core capabilities so counterparties can match with you",
    },
    {
      ok: parseStringArrayJson(input.productsServices).length > 0,
      weight: 10,
      prompt: "Add primary products and services",
    },
    {
      ok: parseStringArrayJson(input.partnershipInterests).length > 0,
      weight: 10,
      prompt: "Select strategic partnership & collaboration interests",
    },
    {
      ok: parseStringArrayJson(input.serviceAreas).length > 0,
      weight: 5,
      prompt: "Define geographic service areas (e.g., DFW, Texas, National)",
    },
    {
      ok:
        parseStringArrayJson(input.naicsCodes).length > 0 ||
        parseStringArrayJson(input.certifications).length > 0,
      weight: 10,
      prompt: "Add NAICS codes or business certifications for procurement matching",
    },
    {
      ok: Boolean(input.aiReadinessLevel && input.aiReadinessLevel !== "unassessed"),
      weight: 5,
      prompt: "Complete your AI & technology readiness stage",
    },
  ];

  let score = 0;
  const missingActions: string[] = [];

  for (const c of checks) {
    if (c.ok) score += c.weight;
    else missingActions.push(c.prompt);
  }

  return { score: Math.min(100, score), missingActions };
}
