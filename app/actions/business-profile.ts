"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import crypto from "crypto";
import { execute, queryOne } from "@/lib/db/mysql";
import { requireMember } from "@/lib/auth/session";
import { evaluateProfileCompleteness } from "@/lib/services/profile-completeness";
import { logAuditEvent } from "@/lib/security/audit";

export type FormState = { error?: string; success?: boolean } | undefined;

function csvToArray(raw: FormDataEntryValue | null): string[] {
  if (typeof raw !== "string") return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const IntelligentProfileSchema = z.object({
  contactName: z.string().min(1, "Primary contact name is required."),
  email: z.string().email("Enter a valid business email."),
  phone: z.string().optional(),
  headline: z.string().optional(),
  description: z.string().optional(),
  websiteUrl: z.string().optional(),
  address: z.string().optional(),
  industry: z.string().optional(),
  businessSize: z
    .enum(["solo", "2_10", "11_50", "51_200", "201_500", "500_plus"])
    .optional(),
  yearsInBusiness: z.coerce.number().int().min(0).max(200).optional(),
  headquartersCity: z.string().optional(),
  headquartersState: z.string().optional(),
  govconExperience: z
    .enum(["none", "exploring", "subcontractor", "prime_contractor"])
    .default("none"),
  aiReadinessLevel: z
    .enum(["unassessed", "exploring", "piloting", "operational", "ai_native"])
    .default("unassessed"),
  capabilityStatementUrl: z.string().optional(),
  linkedinUrl: z.string().optional(),
  visibilityLevel: z.enum(["public", "members_only", "private"]).default("members_only"),
  openToIntroductions: z.boolean().default(true),
  allowDirectMessages: z.boolean().default(true),
});

export async function saveIntelligentBusinessProfile(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const member = await requireMember();

  const parsed = IntelligentProfileSchema.safeParse({
    contactName: formData.get("contactName"),
    email: formData.get("email"),
    phone: formData.get("phone") || undefined,
    headline: formData.get("headline") || undefined,
    description: formData.get("description") || undefined,
    websiteUrl: formData.get("websiteUrl") || undefined,
    address: formData.get("address") || undefined,
    industry: formData.get("industry") || undefined,
    businessSize: formData.get("businessSize") || undefined,
    yearsInBusiness: formData.get("yearsInBusiness") || undefined,
    headquartersCity: formData.get("headquartersCity") || undefined,
    headquartersState: formData.get("headquartersState") || undefined,
    govconExperience: formData.get("govconExperience") || "none",
    aiReadinessLevel: formData.get("aiReadinessLevel") || "unassessed",
    capabilityStatementUrl: formData.get("capabilityStatementUrl") || undefined,
    linkedinUrl: formData.get("linkedinUrl") || undefined,
    visibilityLevel: formData.get("visibilityLevel") || "members_only",
    openToIntroductions: formData.get("openToIntroductions") === "on",
    allowDirectMessages: formData.get("allowDirectMessages") === "on",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid profile data." };
  }

  const d = parsed.data;
  const serviceAreas = csvToArray(formData.get("serviceAreas"));
  const productsServices = csvToArray(formData.get("productsServices"));
  const coreCapabilities = csvToArray(formData.get("coreCapabilities"));
  const targetCustomers = csvToArray(formData.get("targetCustomers"));
  const businessObjectives = csvToArray(formData.get("businessObjectives"));
  const partnershipInterests = csvToArray(formData.get("partnershipInterests"));
  const businessChallenges = csvToArray(formData.get("businessChallenges"));
  const naicsCodes = csvToArray(formData.get("naicsCodes"));
  const certifications = csvToArray(formData.get("certifications"));
  const technologyNeeds = csvToArray(formData.get("technologyNeeds"));
  const collaborationPrefs = csvToArray(formData.get("collaborationPrefs"));

  const { score } = evaluateProfileCompleteness({
    businessName: member.businessName,
    contactName: d.contactName,
    email: d.email,
    description: d.description,
    websiteUrl: d.websiteUrl,
    industry: d.industry,
    businessSize: d.businessSize,
    yearsInBusiness: d.yearsInBusiness,
    serviceAreas,
    coreCapabilities,
    productsServices,
    targetCustomers,
    partnershipInterests,
    naicsCodes,
    certifications,
    aiReadinessLevel: d.aiReadinessLevel,
  });

  try {
    await execute(
      "UPDATE members SET contact_name = ?, email = ?, phone = ?, category = ? WHERE id = ? AND org_id = ?",
      [
        d.contactName,
        d.email.toLowerCase(),
        d.phone ?? null,
        d.industry ?? member.category,
        member.id,
        member.orgId,
      ]
    );

    const listingId = crypto.randomUUID();
    const isPublicListing = d.visibilityLevel === "public" ? 1 : 0;
    await execute(
      `INSERT INTO directory_listings (id, org_id, member_id, is_public, description, website_url, address)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         is_public = VALUES(is_public),
         description = VALUES(description),
         website_url = VALUES(website_url),
         address = VALUES(address)`,
      [
        listingId,
        member.orgId,
        member.id,
        isPublicListing,
        d.description ?? null,
        d.websiteUrl ?? null,
        d.address ?? null,
      ]
    );

    await execute(
      `INSERT INTO business_profiles (
        member_id, org_id, headline, industry, business_size, years_in_business,
        headquarters_city, headquarters_state, service_areas_json, products_services_json,
        core_capabilities_json, target_customers_json, business_objectives_json,
        partnership_interests_json, business_challenges_json, naics_codes_json,
        govcon_experience, certifications_json, capability_statement_url, social_profiles_json,
        ai_readiness_level, technology_needs_json, collaboration_preferences_json,
        open_to_introductions, allow_direct_messages, visibility_level, completeness_score
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        headline = VALUES(headline),
        industry = VALUES(industry),
        business_size = VALUES(business_size),
        years_in_business = VALUES(years_in_business),
        headquarters_city = VALUES(headquarters_city),
        headquarters_state = VALUES(headquarters_state),
        service_areas_json = VALUES(service_areas_json),
        products_services_json = VALUES(products_services_json),
        core_capabilities_json = VALUES(core_capabilities_json),
        target_customers_json = VALUES(target_customers_json),
        business_objectives_json = VALUES(business_objectives_json),
        partnership_interests_json = VALUES(partnership_interests_json),
        business_challenges_json = VALUES(business_challenges_json),
        naics_codes_json = VALUES(naics_codes_json),
        govcon_experience = VALUES(govcon_experience),
        certifications_json = VALUES(certifications_json),
        capability_statement_url = VALUES(capability_statement_url),
        social_profiles_json = VALUES(social_profiles_json),
        ai_readiness_level = VALUES(ai_readiness_level),
        technology_needs_json = VALUES(technology_needs_json),
        collaboration_preferences_json = VALUES(collaboration_preferences_json),
        open_to_introductions = VALUES(open_to_introductions),
        allow_direct_messages = VALUES(allow_direct_messages),
        visibility_level = VALUES(visibility_level),
        completeness_score = VALUES(completeness_score)`,
      [
        member.id,
        member.orgId,
        d.headline ?? null,
        d.industry ?? null,
        d.businessSize ?? null,
        d.yearsInBusiness ?? null,
        d.headquartersCity ?? null,
        d.headquartersState ?? null,
        JSON.stringify(serviceAreas),
        JSON.stringify(productsServices),
        JSON.stringify(coreCapabilities),
        JSON.stringify(targetCustomers),
        JSON.stringify(businessObjectives),
        JSON.stringify(partnershipInterests),
        JSON.stringify(businessChallenges),
        JSON.stringify(naicsCodes),
        d.govconExperience,
        JSON.stringify(certifications),
        d.capabilityStatementUrl ?? null,
        JSON.stringify({ linkedin: d.linkedinUrl || "" }),
        d.aiReadinessLevel,
        JSON.stringify(technologyNeeds),
        JSON.stringify(collaborationPrefs),
        d.openToIntroductions ? 1 : 0,
        d.allowDirectMessages ? 1 : 0,
        d.visibilityLevel,
        score,
      ]
    );

    await logAuditEvent({
      orgId: member.orgId,
      actorMemberId: member.id,
      action: "business_profile.updated",
      entityType: "business_profile",
      entityId: member.id,
      metadata: { completenessScore: score, visibility: d.visibilityLevel },
    });
  } catch (err: any) {
    return { error: err?.message || "Could not save Intelligent Business Profile." };
  }

  revalidatePath("/portal/profile");
  revalidatePath("/portal");
  revalidatePath("/portal/connections");
  revalidatePath("/network");
  return { success: true };
}

const AddRepSchema = z.object({
  fullName: z.string().min(2, "Representative name is required."),
  title: z.string().optional(),
  email: z.string().email("Valid email required."),
  phone: z.string().optional(),
  repRole: z.enum(["representative", "billing"]).default("representative"),
});

export async function addBusinessRepresentative(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const member = await requireMember();
  if (member.repRole !== "primary") {
    return { error: "Only the primary representative can add authorized seats." };
  }

  const parsed = AddRepSchema.safeParse({
    fullName: formData.get("fullName"),
    title: formData.get("title") || undefined,
    email: formData.get("email"),
    phone: formData.get("phone") || undefined,
    repRole: formData.get("repRole") || "representative",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid representative details." };
  }

  // Enforce configurable plan seat limit if assigned
  if (member.planId) {
    const plan = await queryOne<{ included_seats: number }>(
      "SELECT included_seats FROM membership_plans WHERE id = ?",
      [member.planId]
    );
    const currentCount = await queryOne<{ cnt: number }>(
      "SELECT COUNT(*) as cnt FROM business_representatives WHERE member_id = ?",
      [member.id]
    );
    if (plan && (currentCount?.cnt ?? 0) >= plan.included_seats) {
      return {
        error: `Your current membership plan includes ${plan.included_seats} authorized representative seat(s). Contact Alliance Leadership to expand seats.`,
      };
    }
  }

  const repId = crypto.randomUUID();
  const d = parsed.data;

  try {
    await execute(
      `INSERT INTO business_representatives (
        id, org_id, member_id, full_name, title, email, phone, rep_role
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        repId,
        member.orgId,
        member.id,
        d.fullName,
        d.title ?? null,
        d.email.toLowerCase(),
        d.phone ?? null,
        d.repRole,
      ]
    );
  } catch (err: any) {
    return {
      error: err?.message?.includes("Duplicate")
        ? "That representative email is already authorized on your account."
        : "Could not add representative.",
    };
  }

  revalidatePath("/portal/profile");
  return { success: true };
}
