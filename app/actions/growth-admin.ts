"use server";

import { requireOrg, requireUser } from "@/lib/auth/session";
import { canEditMembers } from "@/lib/auth/permissions";
import { execute, queryOne } from "@/lib/db/mysql";
import { logAuditEvent } from "@/lib/security/audit";
import { UserError, runAndReturn, str, optStr } from "@/lib/teams/action-helpers";
import { runAlerts } from "@/lib/alerts/run";
import { headers } from "next/headers";

const BACK = "/growth-admin";
const PILOT_CAP = 50;

async function requireStaff() {
  const org = await requireOrg();
  if (!canEditMembers(org.role)) throw new UserError("You do not have permission to manage member support.");
  return org;
}

/** Concierge queue: assign to me, change status, set follow-up and record the resolution. */
export async function updateConcierge(formData: FormData) {
  await runAndReturn(`${BACK}#concierge`, async () => {
    const org = await requireStaff();
    const user = await requireUser();
    const id = str(formData, "requestId", 36);
    const status = ["open", "assigned", "in_progress", "resolved", "closed"].includes(str(formData, "status")) ? str(formData, "status") : "open";
    const followUp = optStr(formData, "followUp", 10);
    if (followUp && !/^\d{4}-\d{2}-\d{2}$/.test(followUp)) throw new UserError("Enter the follow-up date as YYYY-MM-DD.");
    const resolution = optStr(formData, "resolution", 4000);
    if ((status === "resolved" || status === "closed") && !resolution) throw new UserError("Record what was done before resolving.");
    const assignMe = formData.get("assignMe") === "on";
    const r = await execute(
      `UPDATE concierge_requests SET status = ?, follow_up_at = ?, resolution = COALESCE(?, resolution),
         assigned_user_id = IF(?, ?, assigned_user_id) WHERE id = ? AND org_id = ?`,
      [status, followUp, resolution, assignMe ? 1 : 0, user.id, id, org.id]
    );
    if (r.affectedRows === 0) throw new UserError("Request not found.");
    await logAuditEvent({ orgId: org.id, action: "concierge.updated", entityType: "concierge_request", entityId: id, metadata: { status } });
    return "Request updated.";
  });
}

/** Optional pilot: enrolment requires recorded consent and is capped at 50 businesses. */
export async function enrollPilot(formData: FormData) {
  await runAndReturn(`${BACK}#pilot`, async () => {
    const org = await requireStaff();
    const user = await requireUser();
    const memberId = str(formData, "memberId", 36);
    if (formData.get("consent") !== "on") throw new UserError("Confirm that the business agreed to join the pilot.");
    const m = await queryOne("SELECT id FROM members WHERE id = ? AND org_id = ?", [memberId, org.id]);
    if (!m) throw new UserError("Business not found.");
    const count = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM pilot_enrollments WHERE org_id = ?", [org.id]);
    if (Number(count?.n ?? 0) >= PILOT_CAP) throw new UserError(`The pilot is limited to ${PILOT_CAP} businesses.`);
    const r = await execute(
      `INSERT IGNORE INTO pilot_enrollments (member_id, org_id, consent_recorded_at, baseline_goals, enrolled_by_user_id) VALUES (?, ?, NOW(), ?, ?)`,
      [memberId, org.id, optStr(formData, "baselineGoals", 2000), user.id]
    );
    if (r.affectedRows === 0) return "That business is already enrolled.";
    await logAuditEvent({ orgId: org.id, action: "pilot.enrolled", entityType: "member", entityId: memberId });
    return "Enrolled in the pilot.";
  });
}

export async function updatePilot(formData: FormData) {
  await runAndReturn(`${BACK}#pilot`, async () => {
    const org = await requireStaff();
    const memberId = str(formData, "memberId", 36);
    if (str(formData, "op") === "remove") {
      await execute("DELETE FROM pilot_enrollments WHERE member_id = ? AND org_id = ?", [memberId, org.id]);
      await logAuditEvent({ orgId: org.id, action: "pilot.removed", entityType: "member", entityId: memberId });
      return "Removed from the pilot.";
    }
    const r = await execute(
      "UPDATE pilot_enrollments SET last_review_at = CURDATE(), feedback = COALESCE(?, feedback) WHERE member_id = ? AND org_id = ?",
      [optStr(formData, "feedback", 4000), memberId, org.id]
    );
    if (r.affectedRows === 0) throw new UserError("Enrollment not found.");
    return "Review recorded.";
  });
}

/** Runs alert matching and email digests for this chapter now (same logic as the scheduled job). */
export async function runAlertsNow() {
  await runAndReturn(`${BACK}#alerts`, async () => {
    const org = await requireStaff();
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || (host ? `${proto}://${host}` : "")).replace(/\/$/, "");
    const r = await runAlerts({ orgId: org.id, trigger: "manual", baseUrl });
    await logAuditEvent({ orgId: org.id, action: "alerts.run", entityType: "alert_run", entityId: r.runId, metadata: { alerts: r.alertsCreated, emails: r.emailsSent } });
    return `Alert run complete: ${r.alertsCreated} new alert(s), ${r.emailsSent} email digest(s)${r.sandboxed ? " (sandbox outbox, nothing sent)" : ""}.`;
  });
}
