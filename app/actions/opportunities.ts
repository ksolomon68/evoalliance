"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import crypto from "crypto";
import { execute, queryOne } from "@/lib/db/mysql";
import { requireMember, requireOrg } from "@/lib/auth/session";
import { canEditMembers, canDeleteMembers } from "@/lib/auth/permissions";
import { logAuditEvent } from "@/lib/security/audit";

export type FormState = { error?: string; success?: boolean } | undefined;

const CATEGORIES = [
  "strategic_partnership",
  "gov_contract",
  "commercial_contract",
  "subcontracting",
  "supplier_opportunity",
  "rfp",
  "rfq",
  "business_referral",
  "joint_venture",
  "collaboration",
  "workforce",
  "sponsorship",
] as const;

const OpportunitySchema = z.object({
  category: z.enum(CATEGORIES),
  sourceType: z.enum(["member", "alliance", "evogovcon", "partner"]).default("member"),
  title: z.string().min(3, "Opportunity title is required."),
  summary: z.string().min(15, "Provide a concise summary (at least 15 characters)."),
  requirements: z.string().optional(),
  naicsCodes: z.string().optional(),
  capabilitiesNeeded: z.string().optional(),
  location: z.string().optional(),
  estimatedValueBand: z.string().optional(),
  externalUrl: z.string().optional(),
  expiresAt: z.string().optional(),
});

function splitCsv(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function submitMemberOpportunity(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const member = await requireMember();

  const parsed = OpportunitySchema.safeParse({
    category: formData.get("category"),
    sourceType: "member",
    title: formData.get("title"),
    summary: formData.get("summary"),
    requirements: formData.get("requirements") || undefined,
    naicsCodes: formData.get("naicsCodes") || undefined,
    capabilitiesNeeded: formData.get("capabilitiesNeeded") || undefined,
    location: formData.get("location") || member.marketRegion,
    estimatedValueBand: formData.get("estimatedValueBand") || undefined,
    externalUrl: formData.get("externalUrl") || undefined,
    expiresAt: formData.get("expiresAt") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid opportunity." };
  }

  const d = parsed.data;
  const oppId = crypto.randomUUID();

  await execute(
    `INSERT INTO opportunities (
      id, org_id, member_id, source_type, category, title, summary, requirements,
      naics_codes_json, capabilities_needed_json, location, estimated_value_band,
      external_url, expires_at, status
    ) VALUES (?, ?, ?, 'member', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [
      oppId,
      member.orgId,
      member.id,
      d.category,
      d.title,
      d.summary,
      d.requirements ?? null,
      JSON.stringify(splitCsv(d.naicsCodes)),
      JSON.stringify(splitCsv(d.capabilitiesNeeded)),
      d.location ?? null,
      d.estimatedValueBand ?? null,
      d.externalUrl ?? null,
      d.expiresAt ? new Date(d.expiresAt) : null,
    ]
  );

  await logAuditEvent({
    orgId: member.orgId,
    actorMemberId: member.id,
    action: "opportunity.member_submitted",
    entityType: "opportunity",
    entityId: oppId,
    metadata: { category: d.category },
  });

  revalidatePath("/portal/opportunities");
  return { success: true };
}

export async function createAdminOpportunity(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const org = await requireOrg();
  if (!canEditMembers(org.role)) {
    return { error: "You lack permission to publish curated opportunities." };
  }

  const parsed = OpportunitySchema.safeParse({
    category: formData.get("category"),
    sourceType: formData.get("sourceType") || "alliance",
    title: formData.get("title"),
    summary: formData.get("summary"),
    requirements: formData.get("requirements") || undefined,
    naicsCodes: formData.get("naicsCodes") || undefined,
    capabilitiesNeeded: formData.get("capabilitiesNeeded") || undefined,
    location: formData.get("location") || org.marketRegion,
    estimatedValueBand: formData.get("estimatedValueBand") || undefined,
    externalUrl: formData.get("externalUrl") || undefined,
    expiresAt: formData.get("expiresAt") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid opportunity." };
  }

  const d = parsed.data;
  const oppId = crypto.randomUUID();

  await execute(
    `INSERT INTO opportunities (
      id, org_id, member_id, source_type, category, title, summary, requirements,
      naics_codes_json, capabilities_needed_json, location, estimated_value_band,
      external_url, expires_at, status
    ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')`,
    [
      oppId,
      org.id,
      d.sourceType,
      d.category,
      d.title,
      d.summary,
      d.requirements ?? null,
      JSON.stringify(splitCsv(d.naicsCodes)),
      JSON.stringify(splitCsv(d.capabilitiesNeeded)),
      d.location ?? null,
      d.estimatedValueBand ?? null,
      d.externalUrl ?? null,
      d.expiresAt ? new Date(d.expiresAt) : null,
    ]
  );

  revalidatePath("/opportunity-admin");
  revalidatePath("/opportunities");
  redirect("/opportunity-admin");
}

export async function moderateOpportunity(
  oppId: string,
  status: "approved" | "archived"
) {
  const org = await requireOrg();
  if (status === "archived" && !canDeleteMembers(org.role)) return;
  if (!canEditMembers(org.role)) return;

  await execute(
    "UPDATE opportunities SET status = ? WHERE id = ? AND org_id = ?",
    [status, oppId, org.id]
  );

  await logAuditEvent({
    orgId: org.id,
    action: `opportunity.${status}`,
    entityType: "opportunity",
    entityId: oppId,
  });

  revalidatePath("/opportunity-admin");
  revalidatePath("/opportunities");
  revalidatePath("/portal/opportunities");
}

export async function toggleSaveOpportunity(oppId: string) {
  const member = await requireMember();
  const opp = await queryOne<{ id: string }>(
    "SELECT id FROM opportunities WHERE id = ? AND org_id = ?",
    [oppId, member.orgId]
  );
  if (!opp) return;

  const existing = await queryOne<{ id: string }>(
    "SELECT id FROM saved_opportunities WHERE member_id = ? AND opportunity_id = ? AND org_id = ?",
    [member.id, oppId, member.orgId]
  );

  if (existing) {
    await execute("DELETE FROM saved_opportunities WHERE id = ?", [existing.id]);
  } else {
    await execute(
      "INSERT INTO saved_opportunities (id, org_id, member_id, opportunity_id) VALUES (?, ?, ?, ?)",
      [crypto.randomUUID(), member.orgId, member.id, oppId]
    );
  }

  revalidatePath("/portal/opportunities");
  revalidatePath("/portal");
}
