"use server";

import crypto from "crypto";
import { requireMember, requireOrg } from "@/lib/auth/session";
import { canEditMembers } from "@/lib/auth/permissions";
import { execute, query, queryOne } from "@/lib/db/mysql";
import { logAuditEvent } from "@/lib/security/audit";
import { isValidTimeZone, zonedLocalToUtc } from "@/lib/time";
import { SEARCH_KEYS } from "@/lib/services/opportunity-search";
import { baselineSource } from "@/lib/alerts/run";
import { UserError, runAndReturn, str, optStr, optMoney, currencyOf, safeReturn } from "@/lib/teams/action-helpers";

const ADMIN_BACK = "/opportunity-admin";

// ----------------------------------------------------------------- members


export async function saveSearch(formData: FormData) {
  await runAndReturn("/portal/opportunities", async () => {
    const m = await requireMember();
    const queryObj: Record<string, string> = {};
    for (const k of SEARCH_KEYS) {
      const v = str(formData, k, 200);
      if (v) queryObj[k] = v;
    }
    const label = str(formData, "label", 160) || Object.values(queryObj).join(" · ") || "All opportunities";
    const searchId = crypto.randomUUID();
    await execute(
      "INSERT INTO saved_searches (id, org_id, member_id, label, query_json, alerts_opt_in) VALUES (?, ?, ?, ?, ?, ?)",
      [searchId, m.orgId, m.id, label, JSON.stringify(queryObj), formData.get("alerts") === "on" ? 1 : 0]
    );
    // Listings that already match are not "new"; only later ones will alert.
    await baselineSource("saved_search", searchId);
    return { notice: "Search saved.", redirectTo: `/portal/opportunities?${new URLSearchParams(queryObj).toString()}` };
  });
}

export async function deleteSavedSearch(formData: FormData) {
  await runAndReturn("/portal/opportunities", async () => {
    const m = await requireMember();
    await execute("DELETE FROM saved_searches WHERE id = ? AND member_id = ?", [str(formData, "searchId", 36), m.id]);
    return "Saved search removed.";
  });
}

export async function reportOpportunity(formData: FormData) {
  const back = safeReturn(formData.get("returnTo"), "/portal/opportunities");
  await runAndReturn(back, async () => {
    const m = await requireMember();
    const oppId = str(formData, "opportunityId", 36);
    const reason = ["expired", "duplicate", "inaccurate", "inappropriate", "other"].includes(str(formData, "reason")) ? str(formData, "reason") : "other";
    const opp = await queryOne("SELECT id FROM opportunities WHERE id = ? AND org_id = ?", [oppId, m.orgId]);
    if (!opp) throw new UserError("Opportunity not found.");
    const dup = await queryOne("SELECT id FROM opportunity_reports WHERE opportunity_id = ? AND reporter_member_id = ? AND status = 'open'", [oppId, m.id]);
    if (dup) return "You already reported this listing; an administrator will review it.";
    await execute(
      `INSERT INTO opportunity_reports (id, org_id, opportunity_id, reporter_member_id, reason, note, status) VALUES (?, ?, ?, ?, ?, ?, 'open')
       ON DUPLICATE KEY UPDATE reason = VALUES(reason), note = VALUES(note), status = 'open', created_at = NOW()`,
      [crypto.randomUUID(), m.orgId, oppId, m.id, reason, optStr(formData, "note", 1000)]
    );
    return "Thanks. An administrator will review this listing.";
  });
}

// ------------------------------------------------------------------ admins

async function requireEditor() {
  const org = await requireOrg();
  if (!canEditMembers(org.role)) throw new UserError("You do not have permission to manage opportunities.");
  return org;
}

/** Flags every pursuit built on this opportunity so teams see the change. */
async function flagLinkedPursuits(oppId: string, summary: string) {
  const linked = await query<{ id: string }>("SELECT id FROM team_pursuits WHERE opportunity_id = ?", [oppId]);
  await execute("UPDATE team_pursuits SET opportunity_changed_at = NOW() WHERE opportunity_id = ?", [oppId]);
  for (const p of linked) {
    await execute(
      "INSERT INTO team_activity (id, pursuit_id, action, summary) VALUES (?, ?, 'opportunity.changed', ?)",
      [crypto.randomUUID(), p.id, summary.slice(0, 500)]
    );
  }
  return linked.length;
}

/** Edit marketplace details (deadline, value, teaming policy) and record an amendment. */
export async function amendOpportunity(formData: FormData) {
  await runAndReturn(ADMIN_BACK, async () => {
    const org = await requireEditor();
    const oppId = str(formData, "opportunityId", 36);
    const opp = await queryOne<{ title: string }>("SELECT title FROM opportunities WHERE id = ? AND org_id = ?", [oppId, org.id]);
    if (!opp) throw new UserError("Opportunity not found.");
    const tz = str(formData, "deadlineTz", 64) || "America/Chicago";
    if (!isValidTimeZone(tz)) throw new UserError("Choose a valid time zone.");
    const dl = optStr(formData, "deadline", 20);
    const deadline = dl ? zonedLocalToUtc(dl, tz) : null;
    if (dl && !deadline) throw new UserError("Enter the deadline as a date and time.");
    const policy = ["open", "invite_only", "no_teaming"].includes(str(formData, "teamingPolicy")) ? str(formData, "teamingPolicy") : "open";
    const kind = ["open", "forecast", "historical_award"].includes(str(formData, "listingKind")) ? str(formData, "listingKind") : "open";
    const note = optStr(formData, "amendmentNote", 2000);
    await execute(
      `INSERT INTO opportunity_details (opportunity_id, org_id, issuer, estimated_value, currency, deadline_at, deadline_tz, teaming_policy,
         application_instructions, listing_kind, amended_at, amendment_note, source_checked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, IF(? IS NULL, NULL, NOW()), ?, NOW())
       ON DUPLICATE KEY UPDATE issuer = VALUES(issuer), estimated_value = VALUES(estimated_value), currency = VALUES(currency),
         deadline_at = VALUES(deadline_at), deadline_tz = VALUES(deadline_tz), teaming_policy = VALUES(teaming_policy),
         application_instructions = VALUES(application_instructions), listing_kind = VALUES(listing_kind),
         amended_at = IF(VALUES(amendment_note) IS NULL, amended_at, NOW()),
         amendment_note = COALESCE(VALUES(amendment_note), amendment_note), source_checked_at = NOW()`,
      [
        oppId, org.id, optStr(formData, "issuer", 255), optMoney(formData, "estimatedValue"), currencyOf(formData), deadline, tz, policy,
        optStr(formData, "applicationInstructions", 4000), kind, note, note,
      ]
    );
    if (deadline) await execute("UPDATE opportunities SET expires_at = ? WHERE id = ?", [deadline, oppId]);
    let flagged = 0;
    if (note) flagged = await flagLinkedPursuits(oppId, `The opportunity was amended: ${note}`);
    await logAuditEvent({ orgId: org.id, action: "opportunity.amended", entityType: "opportunity", entityId: oppId, metadata: { note: !!note } });
    return note ? `Amendment recorded. ${flagged} linked team(s) notified in their workspace.` : "Details saved.";
  });
}

/** Closes a listing: no new teams or applications; history is preserved. */
export async function closeOpportunity(formData: FormData) {
  await runAndReturn(ADMIN_BACK, async () => {
    const org = await requireEditor();
    const oppId = str(formData, "opportunityId", 36);
    const reason = str(formData, "reason", 255) || "Closed by an administrator";
    const opp = await queryOne("SELECT id FROM opportunities WHERE id = ? AND org_id = ?", [oppId, org.id]);
    if (!opp) throw new UserError("Opportunity not found.");
    await execute(
      `INSERT INTO opportunity_details (opportunity_id, org_id, closed_at, closed_reason) VALUES (?, ?, NOW(), ?)
       ON DUPLICATE KEY UPDATE closed_at = COALESCE(closed_at, NOW()), closed_reason = VALUES(closed_reason)`,
      [oppId, org.id, reason]
    );
    const flagged = await flagLinkedPursuits(oppId, `The opportunity was closed: ${reason}. New invitations and applications are disabled.`);
    await logAuditEvent({ orgId: org.id, action: "opportunity.closed", entityType: "opportunity", entityId: oppId, metadata: { reason } });
    return `Closed. ${flagged} linked team(s) notified.`;
  });
}

export async function reopenOpportunity(formData: FormData) {
  await runAndReturn(ADMIN_BACK, async () => {
    const org = await requireEditor();
    const oppId = str(formData, "opportunityId", 36);
    await execute("UPDATE opportunity_details SET closed_at = NULL, closed_reason = NULL WHERE opportunity_id = ? AND org_id = ?", [oppId, org.id]);
    await logAuditEvent({ orgId: org.id, action: "opportunity.reopened", entityType: "opportunity", entityId: oppId });
    return "Reopened.";
  });
}

export async function resolveOpportunityReport(formData: FormData) {
  await runAndReturn(ADMIN_BACK, async () => {
    const org = await requireEditor();
    const status = str(formData, "status") === "resolved" ? "resolved" : "dismissed";
    const r = await execute("UPDATE opportunity_reports SET status = ? WHERE id = ? AND org_id = ?", [status, str(formData, "reportId", 36), org.id]);
    if (r.affectedRows === 0) throw new UserError("Report not found.");
    return `Report ${status}.`;
  });
}
