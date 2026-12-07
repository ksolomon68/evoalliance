"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import crypto from "crypto";
import { execute, query, queryOne } from "@/lib/db/mysql";
import { requireMember, requireOrg, getCurrentUser } from "@/lib/auth/session";
import { canEditMembers, canDeleteMembers } from "@/lib/auth/permissions";
import { sendPlatformEmail } from "@/lib/services/notifications";
import { logAuditEvent } from "@/lib/security/audit";

export type FormState = { error?: string; success?: boolean; message?: string } | undefined;

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

function isSupportedVideoUrl(raw?: string): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    return (
      h === "youtube.com" ||
      h === "www.youtube.com" ||
      h === "youtu.be" ||
      h === "vimeo.com" ||
      h === "www.vimeo.com" ||
      h === "player.vimeo.com"
    );
  } catch {
    return false;
  }
}

// =====================================================================
// 1. Community Stories & Member Spotlights
// =====================================================================
const StorySchema = z.object({
  title: z.string().min(4, "Story headline must be at least 4 characters."),
  category: z
    .enum([
      "milestone",
      "community_impact",
      "innovation",
      "partnership_win",
      "member_spotlight",
    ])
    .default("member_spotlight"),
  summary: z.string().min(15, "Provide a brief summary (15+ characters)."),
  body: z.string().min(30, "Share the full story (30+ characters)."),
  imageUrl: z.string().optional(),
});

export async function submitCommunityStory(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const member = await requireMember();

  const parsed = StorySchema.safeParse({
    title: formData.get("title"),
    category: formData.get("category") || "member_spotlight",
    summary: formData.get("summary"),
    body: formData.get("body"),
    imageUrl: formData.get("imageUrl") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid story submission." };
  }
  if (!isSafeHttpsUrl(parsed.data.imageUrl)) {
    return { error: "Story image URL must use HTTPS." };
  }

  const id = crypto.randomUUID();
  try {
    await execute(
      `INSERT INTO community_stories (
        id, org_id, member_id, title, category, summary, body, image_url, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        id,
        member.orgId,
        member.id,
        parsed.data.title,
        parsed.data.category,
        parsed.data.summary,
        parsed.data.body,
        parsed.data.imageUrl?.trim() || null,
      ]
    );
  } catch (err: any) {
    return { error: err?.message || "Could not submit story. Confirm migration 003 is applied." };
  }

  revalidatePath("/portal/stories");
  revalidatePath("/stories");
  return { success: true };
}

export async function moderateCommunityStory(
  storyId: string,
  status: "published" | "returned" | "archived"
) {
  const org = await requireOrg();
  if (status === "archived" && !canDeleteMembers(org.role)) return;
  if (!canEditMembers(org.role)) return;

  await execute(
    `UPDATE community_stories
     SET status = ?, published_at = CASE WHEN ? = 'published' THEN NOW() ELSE published_at END
     WHERE id = ? AND org_id = ?`,
    [status, status, storyId, org.id]
  );

  revalidatePath("/stories");
  revalidatePath("/portal/stories");
}

// =====================================================================
// 2. Ribbon Cuttings & Milestone Celebrations
// =====================================================================
const MilestoneSchema = z.object({
  milestoneType: z
    .enum([
      "ribbon_cutting",
      "grand_opening",
      "expansion",
      "anniversary",
      "business_showcase",
    ])
    .default("ribbon_cutting"),
  title: z.string().min(3, "Event or milestone title is required."),
  preferredDate: z.string().min(8, "Select a preferred date."),
  location: z.string().min(3, "Venue or address is required."),
  expectedGuests: z.coerce.number().int().min(1).max(5000).default(25),
  notes: z.string().optional(),
});

export async function submitMilestoneRequest(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const member = await requireMember();

  const parsed = MilestoneSchema.safeParse({
    milestoneType: formData.get("milestoneType") || "ribbon_cutting",
    title: formData.get("title"),
    preferredDate: formData.get("preferredDate"),
    location: formData.get("location"),
    expectedGuests: formData.get("expectedGuests") || 25,
    notes: formData.get("notes") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid milestone request." };
  }

  const d = parsed.data;
  try {
    await execute(
      `INSERT INTO milestone_requests (
        id, org_id, member_id, milestone_type, title, preferred_date, location, expected_guests, notes, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        crypto.randomUUID(),
        member.orgId,
        member.id,
        d.milestoneType,
        d.title,
        d.preferredDate,
        d.location,
        d.expectedGuests,
        d.notes ?? null,
      ]
    );
  } catch (err: any) {
    return { error: err?.message || "Could not submit milestone request." };
  }

  revalidatePath("/portal/milestones");
  revalidatePath("/milestones");
  return { success: true };
}

export async function updateMilestoneStatus(
  milestoneId: string,
  status: "approved" | "scheduled" | "completed" | "declined"
) {
  const org = await requireOrg();
  if (!canEditMembers(org.role)) return;

  await execute(
    "UPDATE milestone_requests SET status = ? WHERE id = ? AND org_id = ?",
    [status, milestoneId, org.id]
  );

  revalidatePath("/milestones");
  revalidatePath("/portal/milestones");
}

// =====================================================================
// 3. Sponsorship Packages & Commitments
// =====================================================================
const SponsorPackageSchema = z.object({
  name: z.string().min(2, "Package name is required."),
  tierLevel: z.enum(["title", "platinum", "gold", "event", "community"]).default("event"),
  price: z.string().optional(),
  slotsTotal: z.coerce.number().int().min(1).default(5),
  deliverables: z.string().optional(),
});

export async function createSponsorshipPackage(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const org = await requireOrg();
  if (!canEditMembers(org.role)) {
    return { error: "You don't have permission to manage sponsorships." };
  }

  const parsed = SponsorPackageSchema.safeParse({
    name: formData.get("name"),
    tierLevel: formData.get("tierLevel") || "event",
    price: formData.get("price") ? String(formData.get("price")) : "",
    slotsTotal: formData.get("slotsTotal") || 5,
    deliverables: formData.get("deliverables") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid sponsorship package." };
  }

  const d = parsed.data;
  const priceNum = d.price && d.price.trim() ? Number(d.price) : null;

  try {
    await execute(
      `INSERT INTO sponsorship_packages (id, org_id, name, tier_level, price, slots_total, deliverables)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        org.id,
        d.name,
        d.tierLevel,
        priceNum != null && Number.isFinite(priceNum) ? priceNum : null,
        d.slotsTotal,
        d.deliverables ?? null,
      ]
    );
  } catch (err: any) {
    return { error: err?.message || "Could not create sponsorship package." };
  }

  revalidatePath("/sponsorships");
  return { success: true };
}

export async function recordSponsorCommitment(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const org = await requireOrg();
  if (!canEditMembers(org.role)) {
    return { error: "Permission denied." };
  }

  const packageId = String(formData.get("packageId") || "");
  const sponsorName = String(formData.get("sponsorName") || "").trim();
  const amountRaw = String(formData.get("amount") || "").trim();
  const status = String(formData.get("status") || "committed");

  if (!packageId || !sponsorName) {
    return { error: "Select a package and enter the sponsor organization name." };
  }

  const amt = amountRaw ? Number(amountRaw) : null;
  try {
    await execute(
      `INSERT INTO sponsorship_commitments (id, org_id, package_id, sponsor_name, amount, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        org.id,
        packageId,
        sponsorName,
        amt != null && Number.isFinite(amt) ? amt : null,
        ["inquiry", "committed", "paid", "completed", "cancelled"].includes(status)
          ? status
          : "committed",
      ]
    );
  } catch (err: any) {
    return { error: err?.message || "Could not record sponsor commitment." };
  }

  revalidatePath("/sponsorships");
  return { success: true };
}

// =====================================================================
// 4. Communications Hub Broadcasts
// =====================================================================
const AnnouncementSchema = z.object({
  subject: z.string().min(3, "Subject is required."),
  audience: z
    .enum(["all_active", "founding_cohort", "pending_members", "board_leadership"])
    .default("all_active"),
  body: z.string().min(10, "Announcement message must be at least 10 characters."),
  sendEmail: z.boolean().default(false),
});

export async function publishAnnouncement(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const org = await requireOrg();
  if (!canEditMembers(org.role)) {
    return { error: "You don't have permission to send Alliance broadcasts." };
  }

  const parsed = AnnouncementSchema.safeParse({
    subject: formData.get("subject"),
    audience: formData.get("audience") || "all_active",
    body: formData.get("body"),
    sendEmail: formData.get("sendEmail") === "on",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid announcement." };
  }

  const d = parsed.data;
  const user = await getCurrentUser();

  let recipientEmails: string[] = [];
  if (d.audience === "founding_cohort") {
    const rows = await query<{ email: string }>(
      "SELECT email FROM members WHERE org_id = ? AND status = 'active' AND is_founding = 1 AND email IS NOT NULL",
      [org.id]
    );
    recipientEmails = rows.map((r) => r.email);
  } else if (d.audience === "pending_members") {
    const rows = await query<{ email: string }>(
      "SELECT email FROM members WHERE org_id = ? AND status = 'pending' AND email IS NOT NULL",
      [org.id]
    );
    recipientEmails = rows.map((r) => r.email);
  } else if (d.audience === "board_leadership") {
    const rows = await query<{ email: string }>(
      `SELECT m.email FROM board_members bm
       INNER JOIN members m ON m.id = bm.member_id
       WHERE bm.org_id = ? AND m.email IS NOT NULL`,
      [org.id]
    );
    recipientEmails = rows.map((r) => r.email);
  } else {
    const rows = await query<{ email: string }>(
      "SELECT email FROM members WHERE org_id = ? AND status = 'active' AND email IS NOT NULL",
      [org.id]
    );
    recipientEmails = rows.map((r) => r.email);
  }

  const uniqueEmails = Array.from(new Set(recipientEmails.map((e) => e.toLowerCase())));

  if (d.sendEmail && uniqueEmails.length > 0) {
    for (const email of uniqueEmails.slice(0, 100)) {
      await sendPlatformEmail({
        orgId: org.id,
        to: email,
        subject: `[EVOALLIANCE] ${d.subject}`,
        textBody: d.body,
        category: "system",
      });
    }
  }

  const id = crypto.randomUUID();
  try {
    await execute(
      `INSERT INTO alliance_announcements (
        id, org_id, subject, audience, body, send_email, recipients_count, sent_by_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        org.id,
        d.subject,
        d.audience,
        d.body,
        d.sendEmail ? 1 : 0,
        uniqueEmails.length,
        user?.id ?? null,
      ]
    );

    await logAuditEvent({
      orgId: org.id,
      actorUserId: user?.id ?? null,
      action: "communications.broadcast_published",
      entityType: "alliance_announcement",
      entityId: id,
      metadata: { audience: d.audience, recipients: uniqueEmails.length, emailed: d.sendEmail },
    });
  } catch (err: any) {
    return { error: err?.message || "Could not save announcement." };
  }

  revalidatePath("/communications");
  revalidatePath("/portal");
  return {
    success: true,
    message: d.sendEmail
      ? `Announcement published and queued to ${uniqueEmails.length} recipient(s).`
      : `Announcement posted to the Alliance feed (${uniqueEmails.length} targeted member(s)).`,
  };
}

// =====================================================================
// 5. AI Executive Sandbox Cohort Reservations
// =====================================================================
export async function reserveSandboxCohort(formData: FormData) {
  const member = await requireMember();
  const cohortCode = String(formData.get("cohortCode") || "").trim();
  const cohortTitle = String(formData.get("cohortTitle") || "").trim();
  const sessionDate = String(formData.get("sessionDate") || "").trim();
  const roleTrackRaw = String(formData.get("roleTrack") || "owner");
  const roleTrack = ["owner", "operations", "finance", "marketing"].includes(roleTrackRaw)
    ? roleTrackRaw
    : "owner";

  if (!cohortCode || !cohortTitle) return;

  await execute(
    `INSERT INTO sandbox_cohort_reservations (
      id, org_id, member_id, cohort_code, cohort_title, session_date, role_track, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'reserved')
    ON DUPLICATE KEY UPDATE status = 'reserved', role_track = VALUES(role_track)`,
    [
      crypto.randomUUID(),
      member.orgId,
      member.id,
      cohortCode,
      cohortTitle,
      sessionDate || "Upcoming DFW Cohort",
      roleTrack,
    ]
  );

  revalidatePath("/portal/ai-sandbox");
}

export async function cancelSandboxCohort(cohortCode: string) {
  const member = await requireMember();
  await execute(
    "UPDATE sandbox_cohort_reservations SET status = 'cancelled' WHERE member_id = ? AND cohort_code = ? AND org_id = ?",
    [member.id, cohortCode, member.orgId]
  );
  revalidatePath("/portal/ai-sandbox");
}

// =====================================================================
// 6. Member Profile Rich Media (HTTPS Images + YouTube/Vimeo)
// =====================================================================
export async function saveProfileMedia(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const member = await requireMember();
  const coverUrl = String(formData.get("coverImageUrl") || "").trim();
  const logoUrl = String(formData.get("logoImageUrl") || "").trim();
  const videoUrl = String(formData.get("videoUrl") || "").trim();
  const galleryRaw = String(formData.get("galleryUrls") || "");

  if (!isSafeHttpsUrl(coverUrl) || !isSafeHttpsUrl(logoUrl)) {
    return { error: "Cover and logo image URLs must use HTTPS." };
  }
  if (!isSupportedVideoUrl(videoUrl)) {
    return { error: "Video URL must be a valid HTTPS YouTube or Vimeo link." };
  }

  const galleryUrls = galleryRaw
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6);

  for (const g of galleryUrls) {
    if (!isSafeHttpsUrl(g)) {
      return { error: `Gallery image URL must use HTTPS: ${g}` };
    }
  }

  try {
    await execute(
      `INSERT INTO member_profile_media (member_id, org_id, cover_image_url, logo_image_url, video_url, gallery_urls_json)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         cover_image_url = VALUES(cover_image_url),
         logo_image_url = VALUES(logo_image_url),
         video_url = VALUES(video_url),
         gallery_urls_json = VALUES(gallery_urls_json)`,
      [
        member.id,
        member.orgId,
        coverUrl || null,
        logoUrl || null,
        videoUrl || null,
        JSON.stringify(galleryUrls),
      ]
    );

    if (logoUrl) {
      await execute(
        "UPDATE directory_listings SET logo_url = ? WHERE member_id = ? AND org_id = ?",
        [logoUrl, member.id, member.orgId]
      );
    }
  } catch (err: any) {
    return { error: err?.message || "Could not save profile media." };
  }

  revalidatePath("/portal/profile");
  revalidatePath("/network");
  return { success: true };
}

// =====================================================================
// 7. QR Event Check-In Toggle
// =====================================================================
export async function checkInEventAttendee(registrationId: string) {
  const org = await requireOrg();
  if (!canEditMembers(org.role)) return;

  const reg = await queryOne<{ attended_at: string | Date | null }>(
    "SELECT attended_at FROM event_registrations WHERE id = ? AND org_id = ?",
    [registrationId, org.id]
  );
  if (!reg) return;

  await execute(
    "UPDATE event_registrations SET attended_at = ? WHERE id = ? AND org_id = ?",
    [reg.attended_at ? null : new Date(), registrationId, org.id]
  );

  revalidatePath("/checkin");
  revalidatePath("/events");
}
