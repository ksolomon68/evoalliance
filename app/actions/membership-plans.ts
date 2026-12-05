"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import crypto from "crypto";
import { execute } from "@/lib/db/mysql";
import { requireRole } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/security/audit";

export type FormState = { error?: string; success?: boolean } | undefined;

const PlanSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2, "Tier name is required."),
  slug: z.string().min(2, "Slug is required."),
  tierCategory: z.enum([
    "founding",
    "individual",
    "business",
    "corporate",
    "enterprise",
    "strategic_partner",
    "sponsorship",
  ]),
  tagline: z.string().optional(),
  description: z.string().optional(),
  monthlyPrice: z.string().optional(),
  annualPrice: z.string().optional(),
  promotionalPrice: z.string().optional(),
  promotionalLabel: z.string().optional(),
  includedSeats: z.coerce.number().int().min(1).default(2),
  sortOrder: z.coerce.number().int().default(1),
  isFounding: z.boolean().default(false),
  isPublic: z.boolean().default(true),
  isActive: z.boolean().default(true),
  postOpportunities: z.boolean().default(true),
  strategicIntros: z.boolean().default(false),
  privateEvents: z.boolean().default(false),
});

function parseNullableDecimal(val?: string): number | null {
  if (!val || !val.trim()) return null;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export async function upsertMembershipPlan(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const org = await requireRole("admin");

  const rawSlug = String(formData.get("slug") || formData.get("name") || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const parsed = PlanSchema.safeParse({
    id: formData.get("id") || undefined,
    name: formData.get("name"),
    slug: rawSlug,
    tierCategory: formData.get("tierCategory") || "business",
    tagline: formData.get("tagline") || undefined,
    description: formData.get("description") || undefined,
    monthlyPrice: formData.get("monthlyPrice") ? String(formData.get("monthlyPrice")) : "",
    annualPrice: formData.get("annualPrice") ? String(formData.get("annualPrice")) : "",
    promotionalPrice: formData.get("promotionalPrice")
      ? String(formData.get("promotionalPrice"))
      : "",
    promotionalLabel: formData.get("promotionalLabel") || undefined,
    includedSeats: formData.get("includedSeats") || 2,
    sortOrder: formData.get("sortOrder") || 1,
    isFounding: formData.get("isFounding") === "on",
    isPublic: formData.get("isPublic") === "on",
    isActive: formData.get("isActive") === "on",
    postOpportunities: formData.get("postOpportunities") === "on",
    strategicIntros: formData.get("strategicIntros") === "on",
    privateEvents: formData.get("privateEvents") === "on",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid tier configuration." };
  }

  const d = parsed.data;
  const planId = d.id || crypto.randomUUID();
  const monthlyPrice = parseNullableDecimal(d.monthlyPrice);
  const annualPrice = parseNullableDecimal(d.annualPrice);
  const promoPrice = parseNullableDecimal(d.promotionalPrice);

  const entitlements = {
    max_reps: d.includedSeats,
    post_opportunities: d.postOpportunities,
    strategic_intros: d.strategicIntros,
    founding_badge: d.isFounding,
    private_events: d.privateEvents,
    bolt_concierge: true,
  };

  try {
    await execute(
      `INSERT INTO membership_plans (
        id, org_id, slug, name, tier_category, tagline, description,
        monthly_price, annual_price, promotional_price, promotional_label,
        included_seats, is_founding, is_public, is_active, sort_order, entitlements_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        tier_category = VALUES(tier_category),
        tagline = VALUES(tagline),
        description = VALUES(description),
        monthly_price = VALUES(monthly_price),
        annual_price = VALUES(annual_price),
        promotional_price = VALUES(promotional_price),
        promotional_label = VALUES(promotional_label),
        included_seats = VALUES(included_seats),
        is_founding = VALUES(is_founding),
        is_public = VALUES(is_public),
        is_active = VALUES(is_active),
        sort_order = VALUES(sort_order),
        entitlements_json = VALUES(entitlements_json)`,
      [
        planId,
        org.id,
        d.slug,
        d.name,
        d.tierCategory,
        d.tagline ?? null,
        d.description ?? null,
        monthlyPrice,
        annualPrice,
        promoPrice,
        d.promotionalLabel ?? null,
        d.includedSeats,
        d.isFounding ? 1 : 0,
        d.isPublic ? 1 : 0,
        d.isActive ? 1 : 0,
        d.sortOrder,
        JSON.stringify(entitlements),
      ]
    );

    await logAuditEvent({
      orgId: org.id,
      action: "membership_plan.upserted",
      entityType: "membership_plan",
      entityId: planId,
      metadata: { slug: d.slug, monthlyPrice, annualPrice },
    });
  } catch (error: any) {
    return { error: error?.message || "Could not save membership tier." };
  }

  revalidatePath("/settings/membership");
  revalidatePath("/membership");
  return { success: true };
}
