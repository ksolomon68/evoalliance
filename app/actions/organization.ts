"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { execute } from "@/lib/db/mysql";
import { requireRole } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/security/audit";

export type FormState = { error?: string; success?: boolean } | undefined;

const OrgSchema = z.object({
  name: z.string().min(2, "Alliance name must be at least 2 characters."),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Enter a valid hex color like #003258."),
  marketRegion: z.string().min(2).default("Dallas-Fort Worth, TX"),
  advocacyEnabled: z.boolean().default(true),
});

export async function updateOrganization(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const org = await requireRole("admin");

  const parsed = OrgSchema.safeParse({
    name: formData.get("name"),
    primaryColor: formData.get("primaryColor") || "#003258",
    marketRegion: formData.get("marketRegion") || "Dallas-Fort Worth, TX",
    advocacyEnabled: formData.get("advocacyEnabled") === "on",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  try {
    try {
      await execute(
        "UPDATE organizations SET name = ?, primary_color = ?, market_region = ?, advocacy_enabled = ? WHERE id = ?",
        [
          parsed.data.name,
          parsed.data.primaryColor,
          parsed.data.marketRegion,
          parsed.data.advocacyEnabled ? 1 : 0,
          org.id,
        ]
      );
    } catch {
      await execute(
        "UPDATE organizations SET name = ?, primary_color = ? WHERE id = ?",
        [parsed.data.name, parsed.data.primaryColor, org.id]
      );
    }
    await logAuditEvent({
      orgId: org.id,
      action: "organization.settings_updated",
      entityType: "organization",
      entityId: org.id,
    });
  } catch (error: any) {
    return { error: error?.message || "Could not update Alliance settings." };
  }

  revalidatePath("/settings/organization");
  revalidatePath("/dashboard");
  return { success: true };
}
