import { requireMember } from "@/lib/auth/session";
import { safeQuery, safeQueryOne } from "@/lib/db/mysql";
import { parseStringArrayJson } from "@/lib/services/matchmaking";
import {
  IntelligentProfileEditor,
  type ProfileEditorInitial,
} from "@/components/portal/IntelligentProfileEditor";
import type { BusinessProfileRow } from "@/lib/types/database.types";

export default async function PortalProfilePage() {
  const member = await requireMember();

  const [{ row: listing }, { row: bp }, { rows: reps }] = await Promise.all([
    safeQueryOne<{
      description: string | null;
      website_url: string | null;
      address: string | null;
    }>(
      "SELECT description, website_url, address FROM directory_listings WHERE member_id = ?",
      [member.id]
    ),
    safeQueryOne<BusinessProfileRow>(
      "SELECT * FROM business_profiles WHERE member_id = ?",
      [member.id]
    ),
    safeQuery<{
      id: string;
      full_name: string;
      title: string | null;
      email: string;
      rep_role: string;
    }>(
      "SELECT id, full_name, title, email, rep_role FROM business_representatives WHERE member_id = ? ORDER BY created_at ASC",
      [member.id]
    ),
  ]);

  let linkedinUrl = "";
  if (bp?.social_profiles_json) {
    try {
      const parsed =
        typeof bp.social_profiles_json === "string"
          ? JSON.parse(bp.social_profiles_json)
          : bp.social_profiles_json;
      linkedinUrl = parsed?.linkedin || "";
    } catch {}
  }

  const initial: ProfileEditorInitial = {
    businessName: member.businessName,
    contactName: member.contactName ?? "",
    email: member.email ?? "",
    phone: member.phone ?? "",
    headline: bp?.headline ?? "",
    description: listing?.description ?? "",
    websiteUrl: listing?.website_url ?? "",
    address: listing?.address ?? "",
    industry: bp?.industry ?? member.category ?? "",
    businessSize: bp?.business_size ?? "2_10",
    yearsInBusiness: bp?.years_in_business != null ? String(bp.years_in_business) : "",
    headquartersCity: bp?.headquarters_city ?? "Dallas-Fort Worth",
    headquartersState: bp?.headquarters_state ?? "TX",
    serviceAreas: parseStringArrayJson(bp?.service_areas_json).join(", "),
    productsServices: parseStringArrayJson(bp?.products_services_json).join(", "),
    coreCapabilities: parseStringArrayJson(bp?.core_capabilities_json).join(", "),
    targetCustomers: parseStringArrayJson(bp?.target_customers_json).join(", "),
    businessObjectives: parseStringArrayJson(bp?.business_objectives_json).join(", "),
    partnershipInterests: parseStringArrayJson(bp?.partnership_interests_json).join(", "),
    businessChallenges: parseStringArrayJson(bp?.business_challenges_json).join(", "),
    naicsCodes: parseStringArrayJson(bp?.naics_codes_json).join(", "),
    govconExperience: bp?.govcon_experience ?? "none",
    certifications: parseStringArrayJson(bp?.certifications_json).join(", "),
    capabilityStatementUrl: bp?.capability_statement_url ?? "",
    linkedinUrl,
    aiReadinessLevel: bp?.ai_readiness_level ?? "unassessed",
    technologyNeeds: parseStringArrayJson(bp?.technology_needs_json).join(", "),
    collaborationPrefs: parseStringArrayJson(bp?.collaboration_preferences_json).join(", "),
    visibilityLevel: bp?.visibility_level ?? "members_only",
    openToIntroductions:
      bp?.open_to_introductions === undefined ? true : Boolean(bp.open_to_introductions),
    allowDirectMessages:
      bp?.allow_direct_messages === undefined ? true : Boolean(bp.allow_direct_messages),
    completenessScore: bp?.completeness_score ?? 25,
    canManageReps: member.repRole === "primary",
  };

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-white">
        Intelligent Business Profile
      </h1>
      <p className="mt-1 mb-6 text-sm text-slate-300">
        Structure your organization&apos;s capabilities, NAICS codes, certifications, readiness, and privacy preferences to power explainable matchmaking across EVOAlliance.
      </p>

      <IntelligentProfileEditor initial={initial} representatives={reps} />
    </div>
  );
}
