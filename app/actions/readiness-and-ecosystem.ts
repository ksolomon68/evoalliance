"use server";

import { revalidatePath } from "next/cache";
import crypto from "crypto";
import { execute, safeQuery, safeQueryOne } from "@/lib/db/mysql";
import { requireMember, getCurrentUser } from "@/lib/auth/session";
import {
  computeStrategicMatches,
  parseStringArrayJson,
} from "@/lib/services/matchmaking";
import { evaluateProfileCompleteness } from "@/lib/services/profile-completeness";
import { buildBoltRecommendations } from "@/lib/services/bolt/concierge";
import { logAuditEvent } from "@/lib/security/audit";
import type { BusinessProfileRow } from "@/lib/types/database.types";

export type FormState = { error?: string; success?: boolean } | undefined;

export async function submitReadinessAssessment(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const member = await requireMember();
  const assessmentTypeRaw = String(formData.get("assessmentType") || "ai_readiness");
  const assessmentType = (
    ["business_growth", "govcon_readiness", "ai_readiness"].includes(assessmentTypeRaw)
      ? assessmentTypeRaw
      : "ai_readiness"
  ) as "business_growth" | "govcon_readiness" | "ai_readiness";

  const q1 = Number(formData.get("q1") || 1);
  const q2 = Number(formData.get("q2") || 1);
  const q3 = Number(formData.get("q3") || 1);
  const total = q1 + q2 + q3; // 3..9

  const stage =
    total >= 8
      ? "Advancing / Operational"
      : total >= 5
        ? "Structured Foundation"
        : "Foundational Exploration";

  const recommendations: string[] = [];
  if (assessmentType === "ai_readiness") {
    recommendations.push(
      total < 6
        ? "Establish an executive AI acceptable-use and data governance policy via EVOBRAND AI."
        : "Identify 1–2 high-friction administrative workflows for EVOCore automation piloting."
    );
    recommendations.push(
      "Update your AI Readiness & Technology Needs tags on your EVOALLIANCE Business Profile."
    );
  } else if (assessmentType === "govcon_readiness") {
    recommendations.push(
      "Publish NAICS codes, certifications (HUB, 8(a), WOSB, SDVOSB), and Capability Statement on EVOALLIANCE."
    );
    recommendations.push(
      "Connect with complementary prime/subcontracting peers in DFW and activate EVOGovCon solicitation tracking."
    );
  } else {
    recommendations.push(
      "Define 3 target customer segments and initiate 2 Strategic Matchmaking introductions this month."
    );
  }

  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO readiness_assessments (
      id, org_id, member_id, assessment_type, responses_json, readiness_stage, recommendations_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      member.orgId,
      member.id,
      assessmentType,
      JSON.stringify({ q1, q2, q3 }),
      stage,
      JSON.stringify(recommendations),
    ]
  );

  if (assessmentType === "ai_readiness") {
    const mappedAi =
      total >= 8 ? "operational" : total >= 5 ? "piloting" : "exploring";
    await execute(
      "UPDATE business_profiles SET ai_readiness_level = ? WHERE member_id = ?",
      [mappedAi, member.id]
    );
  }

  await logAuditEvent({
    orgId: member.orgId,
    actorMemberId: member.id,
    action: "readiness.assessment_completed",
    entityType: "readiness_assessment",
    entityId: id,
    metadata: { assessmentType, stage },
  });

  revalidatePath("/portal/readiness");
  revalidatePath("/portal");
  return { success: true };
}

export async function updateEcosystemConsents(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const member = await requireMember();
  const user = await getCurrentUser();
  const divisions = ["evogovcon", "evobrand_ai", "evocore", "bolt"] as const;

  for (const div of divisions) {
    const consented = formData.get(`consent_${div}`) === "on" ? 1 : 0;
    await execute(
      `INSERT INTO ecosystem_consents (
        id, org_id, member_id, target_division, scope, consented, updated_by_user_id
      ) VALUES (?, ?, ?, ?, 'profile_and_capabilities', ?, ?)
      ON DUPLICATE KEY UPDATE
        consented = VALUES(consented),
        updated_by_user_id = VALUES(updated_by_user_id)`,
      [
        crypto.randomUUID(),
        member.orgId,
        member.id,
        div,
        consented,
        user?.id ?? null,
      ]
    );
  }

  await logAuditEvent({
    orgId: member.orgId,
    actorUserId: user?.id ?? null,
    actorMemberId: member.id,
    action: "ecosystem.consents_updated",
    entityType: "member",
    entityId: member.id,
  });

  revalidatePath("/portal/readiness");
  revalidatePath("/portal/bolt");
  return { success: true };
}

export async function askBoltConcierge(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const member = await requireMember();
  const user = await getCurrentUser();
  const prompt = String(formData.get("prompt") || "").trim();

  if (prompt.length < 5) {
    return { error: "Describe your business goal or question in a bit more detail." };
  }

  const [
    { row: myListing },
    { row: myProfile },
    { rows: peerMembers },
    { rows: peerProfiles },
    { rows: opps },
    { rows: consentRows },
  ] = await Promise.all([
    safeQueryOne<{ description: string | null; website_url: string | null }>(
      "SELECT description, website_url FROM directory_listings WHERE member_id = ?",
      [member.id]
    ),
    safeQueryOne<BusinessProfileRow>(
      "SELECT * FROM business_profiles WHERE member_id = ?",
      [member.id]
    ),
    safeQuery<{
      id: string;
      business_name: string;
      category: string | null;
      market_region?: string | null;
    }>(
      "SELECT id, business_name, category, market_region FROM members WHERE org_id = ? AND status = 'active'",
      [member.orgId]
    ),
    safeQuery<BusinessProfileRow>(
      "SELECT * FROM business_profiles WHERE org_id = ?",
      [member.orgId]
    ),
    safeQuery<{ title: string }>(
      "SELECT title FROM opportunities WHERE org_id = ? AND status = 'approved' LIMIT 3",
      [member.orgId]
    ),
    safeQuery<{ target_division: string; consented: number | boolean }>(
      "SELECT target_division, consented FROM ecosystem_consents WHERE member_id = ?",
      [member.id]
    ),
  ]);

  const completeness = evaluateProfileCompleteness({
    businessName: member.businessName,
    contactName: member.contactName,
    email: member.email,
    description: myListing?.description,
    websiteUrl: myListing?.website_url,
    industry: myProfile?.industry ?? member.category,
    businessSize: myProfile?.business_size,
    yearsInBusiness: myProfile?.years_in_business,
    serviceAreas: myProfile?.service_areas_json,
    coreCapabilities: myProfile?.core_capabilities_json,
    productsServices: myProfile?.products_services_json,
    targetCustomers: myProfile?.target_customers_json,
    partnershipInterests: myProfile?.partnership_interests_json,
    naicsCodes: myProfile?.naics_codes_json,
    certifications: myProfile?.certifications_json,
    aiReadinessLevel: myProfile?.ai_readiness_level,
  });

  const bpMap = new Map(peerProfiles.map((p) => [p.member_id, p]));
  const matches = computeStrategicMatches(
    {
      memberId: member.id,
      businessName: member.businessName,
      industry: myProfile?.industry ?? member.category,
      marketRegion: member.marketRegion,
      coreCapabilities: parseStringArrayJson(myProfile?.core_capabilities_json),
      productsServices: parseStringArrayJson(myProfile?.products_services_json),
      partnershipInterests: parseStringArrayJson(myProfile?.partnership_interests_json),
      businessChallenges: parseStringArrayJson(myProfile?.business_challenges_json),
      technologyNeeds: parseStringArrayJson(myProfile?.technology_needs_json),
      naicsCodes: parseStringArrayJson(myProfile?.naics_codes_json),
      certifications: parseStringArrayJson(myProfile?.certifications_json),
      govconExperience: myProfile?.govcon_experience ?? "none",
      serviceAreas: parseStringArrayJson(myProfile?.service_areas_json),
      openToIntroductions: true,
      visibilityLevel: myProfile?.visibility_level ?? "members_only",
    },
    peerMembers.map((pm) => {
      const bp = bpMap.get(pm.id);
      return {
        memberId: pm.id,
        businessName: pm.business_name,
        industry: bp?.industry ?? pm.category,
        marketRegion: pm.market_region ?? "Dallas-Fort Worth, TX",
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
    })
  );

  const consents: Record<string, boolean> = {};
  consentRows.forEach((c) => {
    consents[c.target_division] = Boolean(c.consented);
  });

  const boltReply = buildBoltRecommendations(prompt, {
    businessName: member.businessName,
    industry: myProfile?.industry ?? member.category,
    completenessScore: completeness.score,
    missingProfileSteps: completeness.missingActions,
    matchedPeerNames: matches.map((m) => m.candidate.businessName),
    activeOpportunityTitles: opps.map((o) => o.title),
    govconExperience: myProfile?.govcon_experience ?? "none",
    aiReadinessLevel: myProfile?.ai_readiness_level ?? "unassessed",
    consents,
  });

  let convo = (
    await safeQueryOne<{ id: string }>(
      "SELECT id FROM bolt_conversations WHERE member_id = ? AND org_id = ? ORDER BY created_at DESC LIMIT 1",
      [member.id, member.orgId]
    )
  ).row;

  if (!convo) {
    const newId = crypto.randomUUID();
    await execute(
      "INSERT INTO bolt_conversations (id, org_id, member_id, user_id, title) VALUES (?, ?, ?, ?, ?)",
      [newId, member.orgId, member.id, user!.id, prompt.slice(0, 120)]
    );
    convo = { id: newId };
  }

  await execute(
    "INSERT INTO bolt_messages (id, conversation_id, sender, content, mode) VALUES (?, ?, 'member', ?, 'deterministic')",
    [crypto.randomUUID(), convo.id, prompt]
  );

  await execute(
    "INSERT INTO bolt_messages (id, conversation_id, sender, content, recommendations_json, mode) VALUES (?, ?, 'bolt', ?, ?, 'deterministic')",
    [
      crypto.randomUUID(),
      convo.id,
      boltReply.summary,
      JSON.stringify(boltReply.recommendations),
    ]
  );

  revalidatePath("/portal/bolt");
  return { success: true };
}
