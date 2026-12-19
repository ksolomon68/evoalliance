"use server";

import crypto from "crypto";
import type { ResultSetHeader } from "mysql2";
import { execute, queryOne, transaction } from "@/lib/db/mysql";
import { requireMember } from "@/lib/auth/session";
import { logAuditEvent } from "@/lib/security/audit";
import { isValidTimeZone, zonedLocalToUtc } from "@/lib/time";
import { UserError, currencyOf, isDupError, optMoney, optStr, runAndReturn, str } from "@/lib/teams/action-helpers";
import {
  LISTING_CATEGORIES,
  TEAMING_POLICIES,
  canReopenDraft,
  draftSubmitErrors,
  splitList,
  submissionState,
} from "@/lib/services/listing-draft";

const LIST = "/portal/opportunities/drafts";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type DraftRow = {
  id: string;
  org_id: string;
  member_id: string;
  status: "draft" | "submitted" | "discarded";
  category: string;
  title: string;
  summary: string | null;
  requirements: string | null;
  capabilities_csv: string | null;
  naics_csv: string | null;
  location: string | null;
  issuer: string | null;
  estimated_value: string | null;
  currency: string;
  deadline_local: string | null;
  deadline_tz: string;
  teaming_policy: string;
  external_url: string | null;
  submitted_opportunity_id: string | null;
};

/** The member who may edit drafts: an active representative that can act for the business. */
async function actingMember() {
  const member = await requireMember();
  if (!member.canActForBusiness) {
    throw new UserError("Billing-only representatives cannot create or submit listings for this business.");
  }
  return member;
}

/** Loads a draft owned by the active business, or throws. Another business's draft reads as missing. */
async function ownDraft(draftId: string, memberId: string): Promise<DraftRow> {
  if (!UUID.test(draftId)) throw new UserError("That draft was not found.");
  const row = await queryOne<DraftRow>("SELECT * FROM opportunity_drafts WHERE id = ? AND member_id = ?", [draftId, memberId]);
  if (!row || row.status === "discarded") throw new UserError("That draft was not found.");
  return row;
}

/** Starts a draft. The id comes from the form so a double click opens one draft, not two. */
export async function startDraft(formData: FormData): Promise<never> {
  const draftId = str(formData, "draftId", 36);
  return runAndReturn("/portal/opportunities#submit-listing", async () => {
    const member = await actingMember();
    if (!UUID.test(draftId)) throw new UserError("Could not start a draft. Reload the page and try again.");
    try {
      await execute(
        `INSERT INTO opportunity_drafts (id, org_id, member_id, location, created_by_user_id)
         VALUES (?, ?, ?, ?, ?)`,
        [draftId, member.orgId, member.id, member.marketRegion || null, member.userId]
      );
    } catch (e) {
      if (!isDupError(e)) throw e;
      // Same id again: the draft already exists. Only follow it if it is ours.
      await ownDraft(draftId, member.id);
    }
    return { redirectTo: `${LIST}/${draftId}`, notice: "Draft started. Nothing is shared until you submit it." };
  });
}

function readForm(formData: FormData) {
  const category = str(formData, "category", 40);
  const teaming = str(formData, "teamingPolicy", 20);
  const tz = str(formData, "deadlineTz", 64);
  const deadlineLocal = str(formData, "deadlineLocal", 16);
  return {
    category: (LISTING_CATEGORIES as readonly string[]).includes(category) ? category : "subcontracting",
    title: str(formData, "title", 255),
    summary: optStr(formData, "summary", 5000),
    requirements: optStr(formData, "requirements", 5000),
    capabilities: splitList(str(formData, "capabilities", 1000)).join(", ") || null,
    naics: splitList(str(formData, "naics", 500)).filter((n) => /^\d{2,6}$/.test(n)).join(", ") || null,
    location: optStr(formData, "location", 255),
    issuer: optStr(formData, "issuer", 255),
    estimatedValue: optMoney(formData, "estimatedValue"),
    currency: currencyOf(formData),
    deadlineLocal: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(deadlineLocal) ? deadlineLocal : null,
    deadlineTz: isValidTimeZone(tz) ? tz : "America/Chicago",
    teamingPolicy: (TEAMING_POLICIES as readonly string[]).includes(teaming) ? teaming : "open",
    externalUrl: optStr(formData, "externalUrl", 1000),
  };
}

/** Saves the form. Lenient: incomplete drafts are fine. Optionally continues to the preview. */
export async function saveDraft(formData: FormData): Promise<never> {
  const draftId = str(formData, "draftId", 36);
  const preview = str(formData, "next", 10) === "preview";
  return runAndReturn(`${LIST}/${draftId}`, async () => {
    const member = await actingMember();
    const d = await ownDraft(draftId, member.id);
    if (d.status !== "draft") throw new UserError("This listing is under review. Withdraw it to edit.");
    const f = readForm(formData);
    const res = await transaction(async (c) => {
      const [r] = await c.execute<ResultSetHeader>(
        `UPDATE opportunity_drafts SET category = ?, title = ?, summary = ?, requirements = ?, capabilities_csv = ?,
           naics_csv = ?, location = ?, issuer = ?, estimated_value = ?, currency = ?, deadline_local = ?,
           deadline_tz = ?, teaming_policy = ?, external_url = ?
         WHERE id = ? AND member_id = ? AND status = 'draft'`,
        [f.category, f.title, f.summary, f.requirements, f.capabilities, f.naics, f.location, f.issuer,
          f.estimatedValue, f.currency, f.deadlineLocal, f.deadlineTz, f.teamingPolicy, f.externalUrl,
          draftId, member.id]
      );
      return r.affectedRows;
    });
    if (res === 0) throw new UserError("This listing is under review. Withdraw it to edit.");
    return preview
      ? { redirectTo: `${LIST}/${draftId}?preview=1`, notice: "Draft saved. This is how members will see it." }
      : "Draft saved.";
  });
}

/**
 * Sends a draft to moderation. Validation runs here, not on save. The draft is
 * claimed with a compare-and-set inside the transaction, so a second click or a
 * second tab cannot create a second listing.
 */
export async function submitDraft(formData: FormData): Promise<never> {
  const draftId = str(formData, "draftId", 36);
  return runAndReturn(`${LIST}/${draftId}?preview=1`, async () => {
    const member = await actingMember();
    const d = await ownDraft(draftId, member.id);
    if (d.status === "submitted") return { redirectTo: LIST, notice: "Already submitted. It is waiting for review." };

    const deadlineUtc = d.deadline_local ? zonedLocalToUtc(d.deadline_local, d.deadline_tz) : null;
    const value = d.estimated_value === null ? null : Number(d.estimated_value);
    const errors = draftSubmitErrors(
      {
        category: d.category, title: d.title, summary: d.summary, estimatedValue: value,
        deadlineLocal: d.deadline_local, deadlineUtc, teamingPolicy: d.teaming_policy, externalUrl: d.external_url,
      },
      new Date()
    );
    if (errors.length) throw new UserError(`Fix before submitting: ${errors.join(" ")}`);

    const oppId = crypto.randomUUID();
    const claimed = await transaction(async (c) => {
      const [claim] = await c.execute<ResultSetHeader>(
        `UPDATE opportunity_drafts SET status = 'submitted', submitted_opportunity_id = ?, submitted_at = NOW()
         WHERE id = ? AND member_id = ? AND status = 'draft'`,
        [oppId, draftId, member.id]
      );
      if (claim.affectedRows === 0) return false;
      await c.execute(
        `INSERT INTO opportunities (id, org_id, member_id, source_type, category, title, summary, requirements,
           naics_codes_json, capabilities_needed_json, location, external_url, expires_at, status)
         VALUES (?, ?, ?, 'member', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [oppId, d.org_id, member.id, d.category, d.title.trim(), (d.summary ?? "").trim(), d.requirements,
          JSON.stringify(splitList(d.naics_csv)), JSON.stringify(splitList(d.capabilities_csv)), d.location,
          d.external_url, deadlineUtc]
      );
      await c.execute(
        `INSERT INTO opportunity_details (opportunity_id, org_id, issuer, estimated_value, currency, deadline_at, deadline_tz, teaming_policy)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [oppId, d.org_id, d.issuer, value, value === null ? null : d.currency, deadlineUtc,
          deadlineUtc ? d.deadline_tz : null, d.teaming_policy]
      );
      return true;
    });
    if (!claimed) return { redirectTo: LIST, notice: "Already submitted. It is waiting for review." };

    await logAuditEvent({
      orgId: d.org_id, actorUserId: member.userId, actorMemberId: member.id,
      action: "opportunity.member_submitted", entityType: "opportunity", entityId: oppId,
      metadata: { category: d.category, draftId },
    });
    return { redirectTo: LIST, notice: "Submitted for review. Staff will approve it before it appears in the marketplace." };
  });
}

/**
 * Returns a submission to draft so it can be edited: a pending listing is
 * withdrawn from the moderation queue (its unpublished copy is removed); a
 * listing staff did not approve keeps its archived record and the draft reopens. Approved listings cannot be pulled back here (staff close them).
 */
export async function reopenDraft(formData: FormData): Promise<never> {
  const draftId = str(formData, "draftId", 36);
  return runAndReturn(LIST, async () => {
    const member = await actingMember();
    const d = await ownDraft(draftId, member.id);
    if (d.status !== "submitted" || !d.submitted_opportunity_id) return { redirectTo: `${LIST}/${draftId}` };
    const opp = await queryOne<{ status: string; closed_at: Date | null }>(
      `SELECT o.status, od.closed_at FROM opportunities o LEFT JOIN opportunity_details od ON od.opportunity_id = o.id
       WHERE o.id = ? AND o.member_id = ?`,
      [d.submitted_opportunity_id, member.id]
    );
    const state = submissionState(d.status, opp?.status ?? null, opp?.closed_at ?? null);
    if (opp && !canReopenDraft(state)) {
      throw new UserError("This listing is already live. Ask staff to amend or close it.");
    }
    const ok = await transaction(async (c) => {
      if (state === "in_review") {
        // Never published, so nothing a member can see refers to it. Deleting it
        // (details cascade) keeps a withdrawn copy out of the staff queue, where
        // an Approve click would publish something the member pulled back.
        const [w] = await c.execute<ResultSetHeader>(
          "DELETE FROM opportunities WHERE id = ? AND member_id = ? AND status = 'pending'",
          [d.submitted_opportunity_id, member.id]
        );
        // Approved between our read and this write: leave it live.
        if (w.affectedRows === 0) return false;
      }
      await c.execute<ResultSetHeader>(
        `UPDATE opportunity_drafts SET status = 'draft', submitted_opportunity_id = NULL, submitted_at = NULL
         WHERE id = ? AND member_id = ? AND status = 'submitted'`,
        [draftId, member.id]
      );
      return true;
    });
    if (!ok) throw new UserError("Staff approved this listing a moment ago. Ask staff to amend or close it.");
    await logAuditEvent({
      orgId: d.org_id, actorUserId: member.userId, actorMemberId: member.id,
      action: state === "in_review" ? "opportunity.member_withdrawn" : "opportunity.member_reopened",
      entityType: "opportunity", entityId: d.submitted_opportunity_id, metadata: { draftId },
    });
    return {
      redirectTo: `${LIST}/${draftId}`,
      notice: state === "in_review" ? "Withdrawn from review. Edit and submit again when ready." : "Reopened as a draft.",
    };
  });
}

/** Discards an unsubmitted draft. Submitted ones must be withdrawn first. */
export async function discardDraft(formData: FormData): Promise<never> {
  const draftId = str(formData, "draftId", 36);
  return runAndReturn(LIST, async () => {
    const member = await actingMember();
    await ownDraft(draftId, member.id);
    const changed = await transaction(async (c) => {
      const [r] = await c.execute<ResultSetHeader>(
        "UPDATE opportunity_drafts SET status = 'discarded' WHERE id = ? AND member_id = ? AND status = 'draft'",
        [draftId, member.id]
      );
      return r.affectedRows;
    });
    if (!changed) throw new UserError("Withdraw this listing from review before discarding it.");
    return "Draft discarded.";
  });
}
