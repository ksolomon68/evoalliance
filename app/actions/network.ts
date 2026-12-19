"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import crypto from "crypto";
import { execute, queryOne } from "@/lib/db/mysql";
import { requireMember } from "@/lib/auth/session";
import { sendPlatformEmail } from "@/lib/services/notifications";
import { logAuditEvent } from "@/lib/security/audit";

export type FormState = { error?: string; success?: boolean } | undefined;

export async function requestBusinessConnection(formData: FormData) {
  const member = await requireMember();
  const recipientId = String(formData.get("recipientMemberId") || "");
  const connectionType =
    formData.get("connectionType") === "partnership" ? "partnership" : "connection";
  const introMessage = String(formData.get("introMessage") || "").trim();
  const matchReasonsRaw = String(formData.get("matchReasons") || "[]");

  if (!recipientId || recipientId === member.id) return;

  // Disclosure is enforced server-side: private businesses and businesses
  // closed to introductions cannot receive requests, whatever the UI shows.
  const recipient = await queryOne<{ id: string; email: string | null; business_name: string }>(
    `SELECT mb.id, mb.email, mb.business_name FROM members mb
     LEFT JOIN business_profiles bp ON bp.member_id = mb.id
     WHERE mb.id = ? AND mb.org_id = ? AND mb.status = 'active'
       AND COALESCE(bp.visibility_level, 'members_only') <> 'private'
       AND COALESCE(bp.open_to_introductions, 1) = 1`,
    [recipientId, member.orgId]
  );
  if (!recipient) return;

  const id = crypto.randomUUID();
  await execute(
    `INSERT INTO business_connections (
      id, org_id, requester_member_id, recipient_member_id, connection_type, status, intro_message, match_reasons_json
    ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
    ON DUPLICATE KEY UPDATE status = status`,
    [
      id,
      member.orgId,
      member.id,
      recipient.id,
      connectionType,
      introMessage || null,
      matchReasonsRaw,
    ]
  );

  if (recipient.email) {
    await sendPlatformEmail({
      orgId: member.orgId,
      to: recipient.email,
      subject: `EVOALLIANCE: New ${connectionType} request from ${member.businessName}`,
      textBody: `${member.businessName} requested a strategic ${connectionType} on EVOALLIANCE.\n\nReview in your Business Intelligence Hub: /portal/connections`,
      category: "connection_request",
    });
  }

  await logAuditEvent({
    orgId: member.orgId,
    actorMemberId: member.id,
    action: "network.connection_requested",
    entityType: "business_connection",
    entityId: id,
    metadata: { recipientId, connectionType },
  });

  revalidatePath("/portal/connections");
  revalidatePath("/portal");
}

export async function respondToConnection(
  connectionId: string,
  decision: "accepted" | "declined"
) {
  const member = await requireMember();
  await execute(
    `UPDATE business_connections
     SET status = ?, responded_at = NOW()
     WHERE id = ? AND recipient_member_id = ? AND org_id = ?`,
    [decision, connectionId, member.id, member.orgId]
  );
  revalidatePath("/portal/connections");
  revalidatePath("/portal");
}

export async function toggleSaveBusiness(targetMemberId: string) {
  const member = await requireMember();
  if (!targetMemberId || targetMemberId === member.id) return;

  const existing = await queryOne<{ id: string }>(
    "SELECT id FROM saved_businesses WHERE member_id = ? AND saved_member_id = ? AND org_id = ?",
    [member.id, targetMemberId, member.orgId]
  );

  if (existing) {
    await execute("DELETE FROM saved_businesses WHERE id = ?", [existing.id]);
  } else {
    await execute(
      "INSERT INTO saved_businesses (id, org_id, member_id, saved_member_id) VALUES (?, ?, ?, ?)",
      [crypto.randomUUID(), member.orgId, member.id, targetMemberId]
    );
  }

  revalidatePath("/portal/connections");
}

const ReferralSchema = z.object({
  toMemberId: z.string().min(1, "Select a recipient member organization."),
  prospectOrganization: z.string().min(2, "Prospect company or agency name is required."),
  prospectContact: z.string().optional(),
  referralType: z
    .enum(["client_lead", "teaming_partner", "supplier_vendor", "ecosystem_handoff"])
    .default("client_lead"),
  summary: z.string().min(10, "Provide a clear summary of the referral opportunity."),
});

export async function createStrategicReferral(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const member = await requireMember();

  const parsed = ReferralSchema.safeParse({
    toMemberId: formData.get("toMemberId"),
    prospectOrganization: formData.get("prospectOrganization"),
    prospectContact: formData.get("prospectContact") || undefined,
    referralType: formData.get("referralType") || "client_lead",
    summary: formData.get("summary"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid referral details." };
  }

  const d = parsed.data;
  if (d.toMemberId === member.id) {
    return { error: "Choose another Alliance Member to receive the referral." };
  }

  const target = await queryOne<{ id: string; email: string | null }>(
    "SELECT id, email FROM members WHERE id = ? AND org_id = ?",
    [d.toMemberId, member.orgId]
  );
  if (!target) return { error: "Recipient member not found." };

  const refId = crypto.randomUUID();

  await execute(
    `INSERT INTO referrals (
      id, org_id, from_member_id, to_member_id, prospect_organization, prospect_contact, referral_type, summary, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'sent')`,
    [
      refId,
      member.orgId,
      member.id,
      target.id,
      d.prospectOrganization,
      d.prospectContact ?? null,
      d.referralType,
      d.summary,
    ]
  );

  if (target.email) {
    await sendPlatformEmail({
      orgId: member.orgId,
      to: target.email,
      subject: `EVOALLIANCE Strategic Referral from ${member.businessName}`,
      textBody: `${member.businessName} sent you a Strategic Referral (${d.prospectOrganization}). View details in /portal/referrals.`,
      category: "referral",
    });
  }

  revalidatePath("/portal/referrals");
  revalidatePath("/portal");
  return { success: true };
}

export async function updateReferralStatus(referralId: string, formData: FormData) {
  const member = await requireMember();
  const status = String(formData.get("status") || "accepted");
  const allowed = new Set([
    "sent",
    "accepted",
    "in_progress",
    "closed_won",
    "closed_no_fit",
  ]);
  if (!allowed.has(status)) return;

  const rawVal = String(formData.get("selfReportedValue") || "").trim();
  const val = rawVal ? Number(rawVal) : null;

  await execute(
    `UPDATE referrals
     SET status = ?, self_reported_value = ?
     WHERE id = ? AND to_member_id = ? AND org_id = ?`,
    [
      status,
      val != null && Number.isFinite(val) && val >= 0 ? val : null,
      referralId,
      member.id,
      member.orgId,
    ]
  );

  revalidatePath("/portal/referrals");
}

const MessageSchema = z.object({
  recipientMemberId: z.string().min(1, "Choose a recipient."),
  subject: z.string().min(2, "Subject is required."),
  body: z.string().min(2, "Message cannot be empty."),
});

export async function sendDirectMessage(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const member = await requireMember();

  const parsed = MessageSchema.safeParse({
    recipientMemberId: formData.get("recipientMemberId"),
    subject: formData.get("subject"),
    body: formData.get("body"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid message." };
  }

  const d = parsed.data;
  if (d.recipientMemberId === member.id) {
    return { error: "Cannot message your own organization." };
  }

  // Respect recipient direct-messaging privacy preference
  const recipientProfile = await queryOne<{ allow_direct_messages: number | boolean }>(
    "SELECT allow_direct_messages FROM business_profiles WHERE member_id = ? AND org_id = ?",
    [d.recipientMemberId, member.orgId]
  );
  if (recipientProfile && !Boolean(recipientProfile.allow_direct_messages)) {
    return {
      error:
        "This organization has opted out of unsolicited direct messages. Send a connection request first.",
    };
  }

  const [memberA, memberB] =
    member.id < d.recipientMemberId
      ? [member.id, d.recipientMemberId]
      : [d.recipientMemberId, member.id];

  let thread = await queryOne<{ id: string }>(
    "SELECT id FROM message_threads WHERE member_a_id = ? AND member_b_id = ? AND org_id = ?",
    [memberA, memberB, member.orgId]
  );

  if (!thread) {
    const newThreadId = crypto.randomUUID();
    await execute(
      `INSERT INTO message_threads (id, org_id, member_a_id, member_b_id, subject)
       VALUES (?, ?, ?, ?, ?)`,
      [newThreadId, member.orgId, memberA, memberB, d.subject]
    );
    thread = { id: newThreadId };
  } else {
    await execute(
      "UPDATE message_threads SET last_message_at = NOW() WHERE id = ?",
      [thread.id]
    );
  }

  await execute(
    `INSERT INTO messages (id, org_id, thread_id, sender_member_id, body)
     VALUES (?, ?, ?, ?, ?)`,
    [crypto.randomUUID(), member.orgId, thread.id, member.id, d.body]
  );

  revalidatePath("/portal/messages");
  return { success: true };
}
