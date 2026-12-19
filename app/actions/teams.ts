"use server";

import crypto from "crypto";
import { execute, query, queryOne, transaction } from "@/lib/db/mysql";
import { requireMember, type CurrentMember } from "@/lib/auth/session";
import { getTeamAccess, requireTeamCapability } from "@/lib/teams/access";
import {
  UserError,
  isDupError,
  runAndReturn,
  safeReturn,
  logTeamActivity,
  str,
  optStr,
  optMoney,
  currencyOf,
  hashToken,
} from "@/lib/teams/action-helpers";
import { loadTaxonomy } from "@/lib/teams/data";
import { loadOpenOpportunity, opportunityClosed, type OppRow } from "@/lib/teams/opportunity";
import { resolveCapability, customCapabilityId } from "@/lib/services/capabilities";
import { parseStringArrayJson } from "@/lib/services/matchmaking";
import {
  canTransition,
  isRecruitable,
  effectiveInvitationStatus,
  PURSUIT_STATUS_LABELS,
  TEAM_ROLES,
  type PursuitStatus,
  type TeamRole,
  type InvitationStatus,
} from "@/lib/services/team-permissions";
import { zonedLocalToUtc, isValidTimeZone } from "@/lib/time";
import { sendPlatformEmail, isEmailSandboxed } from "@/lib/services/notifications";
import { logAuditEvent } from "@/lib/security/audit";

const ws = (id: string, tab = "overview") => `/portal/teams/${id}?tab=${tab}`;

async function actingMember(): Promise<CurrentMember> {
  const m = await requireMember();
  if (!m.canActForBusiness) {
    throw new UserError("Billing-only representatives cannot act for this business in teams.");
  }
  return m;
}

async function recordStatus(
  pursuitId: string,
  from: string | null,
  to: string,
  m: CurrentMember,
  note: string | null = null
) {
  await execute(
    `INSERT INTO team_status_history (id, pursuit_id, from_status, to_status, changed_by_user_id, changed_by_member_id, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [crypto.randomUUID(), pursuitId, from, to, m.userId, m.id, note]
  );
}

// ---------------------------------------------------------------------------
// A. Define the pursuit
// ---------------------------------------------------------------------------

export async function createPursuit(formData: FormData) {
  const m = await requireMember();
  // Client-generated id makes a retried submit idempotent.
  const rawId = str(formData, "pursuitId", 36);
  const id = /^[0-9a-f-]{36}$/i.test(rawId) ? rawId : crypto.randomUUID();
  await runAndReturn("/portal/teams/new", async () => {
    if (!m.canActForBusiness) throw new UserError("Billing-only representatives cannot start a team.");
    const existing = await queryOne<{ owner_member_id: string }>("SELECT owner_member_id FROM team_pursuits WHERE id = ?", [id]);
    if (existing) {
      if (existing.owner_member_id !== m.id) throw new UserError("That draft belongs to another business.");
      return { redirectTo: ws(id, "requirements"), notice: "Draft already saved." };
    }

    const kind = str(formData, "kind") === "alliance" ? "alliance" : "opportunity";
    const oppId = optStr(formData, "opportunityId", 36);
    let opp: OppRow | null = null;
    if (oppId) {
      opp = await loadOpenOpportunity(oppId, m.orgId);
      if (!opp) throw new UserError("That opportunity is not available to you.");
      if (opportunityClosed(opp)) throw new UserError("That opportunity is closed and no longer accepts new teams.");
      if (opp.teaming_policy === "no_teaming") throw new UserError("The publisher does not allow teaming on this opportunity.");
    }
    const title = str(formData, "title", 255) || opp?.title || "";
    if (title.length < 3) throw new UserError("Give the pursuit a title of at least 3 characters.");

    const tz = str(formData, "deadlineTz", 64) || opp?.deadline_tz || "America/Chicago";
    if (!isValidTimeZone(tz)) throw new UserError("Choose a valid time zone.");
    const deadlineLocal = str(formData, "deadline", 20);
    let deadline: Date | null = opp?.deadline_at ? new Date(opp.deadline_at) : null;
    if (deadlineLocal) {
      deadline = zonedLocalToUtc(deadlineLocal, tz);
      if (!deadline) throw new UserError("Enter the deadline as a date and time.");
    }
    if (kind === "alliance") deadline = null;

    const sourceRaw = str(formData, "source");
    const source = kind === "alliance"
      ? "alliance"
      : oppId
        ? (sourceRaw === "saved_project" ? "saved_project" : "published_listing")
        : sourceRaw === "document" ? "document" : "manual";
    const visibility = ["private", "members", "public"].includes(str(formData, "visibility")) ? str(formData, "visibility") : "private";
    const estimated = optMoney(formData, "estimatedValue") ?? (opp?.estimated_value ? Number(opp.estimated_value) : null);

    await transaction(async (conn) => {
      await conn.execute(
        `INSERT INTO team_pursuits (id, org_id, owner_member_id, kind, opportunity_id, source, title, scope, location,
           estimated_value, currency, deadline_at, deadline_tz, deliverables, qualifications, visibility,
           recruitment_open, status, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`,
        [
          id, m.orgId, m.id, kind, oppId, source, title,
          optStr(formData, "scope") ?? opp?.summary ?? null,
          optStr(formData, "location", 255) ?? opp?.location ?? null,
          estimated, estimated !== null ? currencyOf(formData) : null,
          deadline, kind === "alliance" ? null : tz,
          optStr(formData, "deliverables"),
          optStr(formData, "qualifications") ?? opp?.requirements ?? null,
          visibility,
          formData.get("recruitmentOpen") === "on" ? 1 : 0,
          m.userId,
        ]
      );
      await conn.execute(
        `INSERT INTO team_members (id, pursuit_id, member_id, role, team_role_label, status)
         VALUES (?, ?, ?, 'owner', 'Lead business', 'active')`,
        [crypto.randomUUID(), id, m.id]
      );
      await conn.execute(
        `INSERT INTO team_status_history (id, pursuit_id, from_status, to_status, changed_by_user_id, changed_by_member_id, note)
         VALUES (?, ?, NULL, 'draft', ?, ?, 'Pursuit created')`,
        [crypto.randomUUID(), id, m.userId, m.id]
      );

      // Listing capabilities become SUGGESTED requirements: a person must
      // approve each one before it counts toward coverage.
      if (opp) {
        const taxonomy = await loadTaxonomy();
        const needed = parseStringArrayJson(opp.capabilities_needed_json);
        let order = 0;
        for (const label of needed.slice(0, 40)) {
          const hit = resolveCapability(label, taxonomy);
          await conn.execute(
            `INSERT INTO team_requirements (id, pursuit_id, capability_id, label, importance, weight, holder_scope,
               source_ref, suggestion_state, sort_order)
             VALUES (?, ?, ?, ?, 'mandatory', 1, 'team', ?, 'suggested', ?)`,
            [crypto.randomUUID(), id, hit?.id ?? null, label.slice(0, 255), "Opportunity listing: capabilities needed", order++]
          );
        }
      }
    });
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "pursuit.created", `${m.businessName} started "${title}".`);
    await logAuditEvent({ orgId: m.orgId, actorUserId: m.userId, actorMemberId: m.id, action: "team.pursuit_created", entityType: "team_pursuit", entityId: id });
    return { redirectTo: ws(id, "requirements"), notice: "Draft saved. Next, confirm the requirements." };
  });
}

export async function updatePursuit(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(ws(id, "settings"), async () => {
    const m = await actingMember();
    const { pursuit } = await requireTeamCapability(id, m, "edit_pursuit");
    const tz = str(formData, "deadlineTz", 64) || pursuit.deadline_tz || "America/Chicago";
    if (!isValidTimeZone(tz)) throw new UserError("Choose a valid time zone.");
    const dl = str(formData, "deadline", 20);
    const deadline = pursuit.kind === "alliance" || !dl ? null : zonedLocalToUtc(dl, tz);
    if (dl && pursuit.kind !== "alliance" && !deadline) throw new UserError("Enter the deadline as a date and time.");
    const title = str(formData, "title", 255);
    if (title.length < 3) throw new UserError("Title must be at least 3 characters.");
    const visibility = ["private", "members", "public"].includes(str(formData, "visibility")) ? str(formData, "visibility") : pursuit.visibility;
    const estimated = optMoney(formData, "estimatedValue");
    await execute(
      `UPDATE team_pursuits SET title = ?, scope = ?, location = ?, estimated_value = ?, currency = ?,
         deadline_at = ?, deadline_tz = ?, deliverables = ?, qualifications = ?, visibility = ?, recruitment_open = ?
       WHERE id = ?`,
      [
        title, optStr(formData, "scope"), optStr(formData, "location", 255), estimated,
        estimated !== null ? currencyOf(formData) : null, deadline, pursuit.kind === "alliance" ? null : tz,
        optStr(formData, "deliverables"), optStr(formData, "qualifications"), visibility,
        formData.get("recruitmentOpen") === "on" ? 1 : 0, id,
      ]
    );
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "pursuit.updated", "Pursuit details updated.");
    return "Pursuit saved.";
  });
}

export async function changePursuitStatus(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(ws(id, "overview"), async () => {
    const m = await actingMember();
    const { pursuit } = await requireTeamCapability(id, m, "change_status");
    const to = str(formData, "status") as PursuitStatus;
    if (!(to in PURSUIT_STATUS_LABELS)) throw new UserError("Unknown status.");
    if (!canTransition(pursuit.status, to, pursuit.kind)) {
      throw new UserError(`A pursuit cannot move from ${PURSUIT_STATUS_LABELS[pursuit.status]} to ${PURSUIT_STATUS_LABELS[to]}.`);
    }
    if (to === "awarded") throw new UserError("Record the award on the Outcome tab; it sets this status.");
    const note = optStr(formData, "note", 500);
    let extra = "";
    const params: unknown[] = [to];
    if (to === "submitted") {
      const proposed = optMoney(formData, "proposedAmount");
      extra = ", submitted_at = NOW(), proposed_amount = ?, proposed_currency = ?";
      params.push(proposed, proposed !== null ? currencyOf(formData, "proposedCurrency") : null);
    }
    if (["submitted", "under_review", "not_awarded", "withdrawn", "completed", "archived"].includes(to)) {
      extra += ", recruitment_open = 0";
    }
    params.push(id, pursuit.status);
    // Compare-and-set on the old status so two concurrent changes cannot both apply.
    const r = await execute(`UPDATE team_pursuits SET status = ?${extra} WHERE id = ? AND status = ?`, params as never[]);
    if (r.affectedRows === 0) throw new UserError("The status changed while you were editing. Reload and try again.");
    await recordStatus(id, pursuit.status, to, m, note);
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "pursuit.status", `Status changed to ${PURSUIT_STATUS_LABELS[to]}.`);
    return `Status changed to ${PURSUIT_STATUS_LABELS[to]}.`;
  });
}

// ---------------------------------------------------------------------------
// B. Requirements
// ---------------------------------------------------------------------------

async function capabilityFor(label: string, explicit: string | null, member: CurrentMember): Promise<string | null> {
  const taxonomy = await loadTaxonomy();
  if (explicit && taxonomy.some((t) => t.id === explicit)) return explicit;
  const hit = resolveCapability(label, taxonomy);
  if (hit) return hit.id;
  // Custom entry path: keep a stable id for the free-text capability.
  const cid = customCapabilityId(label);
  await execute(
    `INSERT IGNORE INTO capability_taxonomy (id, label, sector, synonyms_json, is_custom, created_by_member_id)
     VALUES (?, ?, 'other', JSON_ARRAY(), 1, ?)`,
    [cid, label.slice(0, 160), member.id]
  );
  return cid;
}

function readRequirementFields(formData: FormData) {
  const label = str(formData, "label", 255);
  if (label.length < 2) throw new UserError("Describe the requirement.");
  const importance = ["mandatory", "preferred", "optional"].includes(str(formData, "importance")) ? str(formData, "importance") : "mandatory";
  const holder = ["lead", "specific", "team"].includes(str(formData, "holderScope")) ? str(formData, "holderScope") : "team";
  const weightRaw = Number(str(formData, "weight", 10) || "1");
  const weight = Number.isFinite(weightRaw) && weightRaw > 0 && weightRaw <= 100 ? weightRaw : 1;
  return {
    label,
    importance,
    holder,
    weight,
    responsible: optStr(formData, "responsibleMemberId", 36),
    description: optStr(formData, "description"),
    sourceRef: optStr(formData, "sourceRef", 255),
    review: formData.get("needsProfessionalReview") === "on" ? 1 : 0,
  };
}

async function assertResponsibleOnTeam(pursuitId: string, responsible: string | null, holder: string) {
  if (holder !== "specific") return null;
  if (!responsible) throw new UserError("Choose which participant must hold this requirement.");
  const ok = await queryOne("SELECT id FROM team_members WHERE pursuit_id = ? AND member_id = ? AND status = 'active'", [pursuitId, responsible]);
  if (!ok) throw new UserError("The responsible business must be an active team member.");
  return responsible;
}

export async function addRequirement(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(ws(id, "requirements"), async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "manage_requirements");
    const f = readRequirementFields(formData);
    const responsible = await assertResponsibleOnTeam(id, f.responsible, f.holder);
    const cap = await capabilityFor(f.label, optStr(formData, "capabilityId", 80), m);
    const next = await queryOne<{ n: number }>("SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM team_requirements WHERE pursuit_id = ?", [id]);
    await execute(
      `INSERT INTO team_requirements (id, pursuit_id, capability_id, label, description, importance, weight, holder_scope,
         responsible_member_id, source_ref, needs_professional_review, suggestion_state, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?)`,
      [crypto.randomUUID(), id, cap, f.label, f.description, f.importance, f.weight, f.holder, responsible, f.sourceRef, f.review, Number(next?.n ?? 1)]
    );
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "requirement.added", `Requirement added: ${f.label}.`);
    return "Requirement added.";
  });
}

export async function updateRequirement(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const reqId = str(formData, "requirementId", 36);
  await runAndReturn(ws(id, "requirements"), async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "manage_requirements");
    const f = readRequirementFields(formData);
    const responsible = await assertResponsibleOnTeam(id, f.responsible, f.holder);
    const cap = await capabilityFor(f.label, optStr(formData, "capabilityId", 80), m);
    const r = await execute(
      `UPDATE team_requirements SET label = ?, description = ?, importance = ?, weight = ?, holder_scope = ?,
         responsible_member_id = ?, source_ref = ?, needs_professional_review = ?, capability_id = ?,
         suggestion_state = IF(suggestion_state = 'suggested', 'approved', suggestion_state)
       WHERE id = ? AND pursuit_id = ?`,
      [f.label, f.description, f.importance, f.weight, f.holder, responsible, f.sourceRef, f.review, cap, reqId, id]
    );
    if (r.affectedRows === 0) throw new UserError("Requirement not found.");
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "requirement.updated", `Requirement updated: ${f.label}.`);
    return "Requirement saved.";
  });
}

export async function decideSuggestedRequirement(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const reqId = str(formData, "requirementId", 36);
  const decision = str(formData, "decision") === "reject" ? "rejected" : "approved";
  await runAndReturn(ws(id, "requirements"), async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "manage_requirements");
    await execute(
      "UPDATE team_requirements SET suggestion_state = ? WHERE id = ? AND pursuit_id = ? AND suggestion_state = 'suggested'",
      [decision, reqId, id]
    );
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "requirement.suggestion", `Suggested requirement ${decision}.`);
    return decision === "approved" ? "Suggestion approved." : "Suggestion rejected.";
  });
}

export async function deleteRequirement(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const reqId = str(formData, "requirementId", 36);
  await runAndReturn(ws(id, "requirements"), async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "manage_requirements");
    const row = await queryOne<{ label: string }>("SELECT label FROM team_requirements WHERE id = ? AND pursuit_id = ?", [reqId, id]);
    if (!row) throw new UserError("Requirement not found.");
    await execute("DELETE FROM team_requirements WHERE id = ? AND pursuit_id = ?", [reqId, id]);
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "requirement.removed", `Requirement removed: ${row.label}.`);
    return "Requirement removed.";
  });
}

// ---------------------------------------------------------------------------
// C. Coverage claims and review
// ---------------------------------------------------------------------------

export async function claimCoverage(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const reqId = str(formData, "requirementId", 36);
  await runAndReturn(ws(id, "requirements"), async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "claim_coverage");
    const req = await queryOne<{ id: string; label: string }>("SELECT id, label FROM team_requirements WHERE id = ? AND pursuit_id = ?", [reqId, id]);
    if (!req) throw new UserError("Requirement not found.");
    const status = str(formData, "status") === "partial" ? "partial" : "claimed";
    const credentialId = optStr(formData, "credentialId", 36);
    let expires: string | null = optStr(formData, "evidenceExpiresAt", 10);
    if (credentialId) {
      const cred = await queryOne<{ expires_at: Date | null }>(
        "SELECT expires_at FROM business_credentials WHERE id = ? AND member_id = ?",
        [credentialId, m.id]
      );
      if (!cred) throw new UserError("That credential does not belong to your business.");
      if (cred.expires_at && !expires) expires = new Date(cred.expires_at).toISOString().slice(0, 10);
    }
    // A new or changed claim always returns to "awaiting review".
    await execute(
      `INSERT INTO team_requirement_coverage (id, pursuit_id, requirement_id, member_id, status, evidence_note, credential_id,
         evidence_expires_at, claimed_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status), evidence_note = VALUES(evidence_note),
         credential_id = VALUES(credential_id), evidence_expires_at = VALUES(evidence_expires_at),
         claimed_by_user_id = VALUES(claimed_by_user_id), reviewed_by_user_id = NULL, reviewed_by_name = NULL, reviewed_at = NULL`,
      [crypto.randomUUID(), id, reqId, m.id, status, optStr(formData, "evidenceNote", 2000), credentialId, expires, m.userId]
    );
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "coverage.claimed", `${m.businessName} claimed ${status === "partial" ? "partial " : ""}coverage of ${req.label}.`);
    return "Coverage claim submitted for review.";
  });
}

export async function reviewCoverage(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const claimId = str(formData, "claimId", 36);
  const decisionRaw = str(formData, "decision");
  const decision = ["confirmed", "partial", "rejected"].includes(decisionRaw) ? decisionRaw : null;
  await runAndReturn(ws(id, "requirements"), async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "confirm_coverage");
    if (!decision) throw new UserError("Choose confirm, partial or reject.");
    const claim = await queryOne<{ member_id: string; label: string; business_name: string }>(
      `SELECT c.member_id, r.label, mb.business_name FROM team_requirement_coverage c
       INNER JOIN team_requirements r ON r.id = c.requirement_id
       INNER JOIN members mb ON mb.id = c.member_id
       WHERE c.id = ? AND c.pursuit_id = ?`,
      [claimId, id]
    );
    if (!claim) throw new UserError("Claim not found.");
    if (decision === "confirmed") {
      const active = await queryOne("SELECT id FROM team_members WHERE pursuit_id = ? AND member_id = ? AND status = 'active'", [id, claim.member_id]);
      if (!active) throw new UserError("Only accepted team members can have confirmed coverage.");
    }
    await execute(
      `UPDATE team_requirement_coverage SET status = ?, reviewed_by_user_id = ?, reviewed_by_name = ?, reviewed_at = NOW()
       WHERE id = ? AND pursuit_id = ?`,
      [decision, m.userId, `${m.userName} (${m.businessName})`, claimId, id]
    );
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "coverage.reviewed", `${claim.business_name}'s coverage of ${claim.label}: ${decision}.`);
    return `Coverage ${decision}.`;
  });
}

// ---------------------------------------------------------------------------
// D. Partner discovery actions
// ---------------------------------------------------------------------------

export async function setShortlist(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const back = safeReturn(formData.get("returnTo"), ws(id, "partners"));
  await runAndReturn(back, async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "find_partners");
    const target = str(formData, "memberId", 36);
    const stateRaw = str(formData, "state");
    const state = ["shortlisted", "dismissed", "info_requested"].includes(stateRaw) ? stateRaw : "shortlisted";
    const reason = optStr(formData, "manualReason", 1000);
    const cand = await queryOne<{ business_name: string }>("SELECT business_name FROM members WHERE id = ? AND org_id = ? AND status = 'active'", [target, m.orgId]);
    if (!cand || target === m.id) throw new UserError("Business not found.");
    await execute(
      `INSERT INTO team_shortlist (id, pursuit_id, member_id, requirement_id, state, manual_reason, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE state = VALUES(state), manual_reason = COALESCE(VALUES(manual_reason), manual_reason),
         requirement_id = COALESCE(VALUES(requirement_id), requirement_id)`,
      [crypto.randomUUID(), id, target, optStr(formData, "requirementId", 36), state, reason, m.userId]
    );
    if (state === "dismissed") {
      await execute(
        `INSERT IGNORE INTO match_feedback (id, org_id, member_id, candidate_member_id, context_type, context_id, feedback, created_by_user_id)
         VALUES (?, ?, ?, ?, 'pursuit', ?, 'dismissed', ?)`,
        [crypto.randomUUID(), m.orgId, m.id, target, id, m.userId]
      );
    }
    if (state === "info_requested") {
      await requestInfo(m, target, id, optStr(formData, "question", 1000));
    }
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, `partner.${state}`, `${cand.business_name} ${state.replace("_", " ")}.`);
    return state === "dismissed" ? `${cand.business_name} dismissed for this pursuit.` : state === "info_requested" ? "Information request sent." : `${cand.business_name} shortlisted.`;
  });
}

async function requestInfo(m: CurrentMember, target: string, pursuitId: string, question: string | null) {
  const p = await queryOne<{ title: string }>("SELECT title FROM team_pursuits WHERE id = ?", [pursuitId]);
  const recipient = await queryOne<{ email: string | null }>("SELECT email FROM members WHERE id = ?", [target]);
  // Introduction-style request via the existing connections model (in-app).
  await execute(
    `INSERT INTO business_connections (id, org_id, requester_member_id, recipient_member_id, connection_type, status, intro_message, match_reasons_json)
     VALUES (?, ?, ?, ?, 'partnership', 'pending', ?, ?)
     ON DUPLICATE KEY UPDATE intro_message = IF(status = 'pending', VALUES(intro_message), intro_message)`,
    [crypto.randomUUID(), m.orgId, m.id, target, (question ?? `Information request about teaming on "${p?.title ?? "a pursuit"}".`).slice(0, 2000), JSON.stringify([`Team pursuit: ${p?.title ?? ""}`])]
  );
  if (recipient?.email) {
    await sendPlatformEmail({
      orgId: m.orgId,
      to: recipient.email,
      subject: `EVOALLIANCE: ${m.businessName} has a question about teaming`,
      textBody: `${m.businessName} asked: ${question ?? "Would you be interested in teaming?"}\n\nReply from Matchmaking in your Business Intelligence Hub: /portal/connections`,
      category: "connection_request",
    });
  }
}

export async function requestIntroduction(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(safeReturn(formData.get("returnTo"), ws(id, "partners")), async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "find_partners");
    const target = str(formData, "memberId", 36);
    const visible = await queryOne<{ business_name: string }>(
      `SELECT mb.business_name FROM members mb LEFT JOIN business_profiles bp ON bp.member_id = mb.id
       WHERE mb.id = ? AND mb.org_id = ? AND mb.status = 'active'
         AND COALESCE(bp.visibility_level, 'members_only') <> 'private' AND COALESCE(bp.open_to_introductions, 1) = 1`,
      [target, m.orgId]
    );
    if (!visible || target === m.id) throw new UserError("This business is not accepting introductions.");
    await requestInfo(m, target, id, optStr(formData, "message", 1000));
    await execute(
      `INSERT INTO team_shortlist (id, pursuit_id, member_id, state, created_by_user_id) VALUES (?, ?, ?, 'introduced', ?)
       ON DUPLICATE KEY UPDATE state = 'introduced'`,
      [crypto.randomUUID(), id, target, m.userId]
    );
    await execute(
      `INSERT IGNORE INTO match_feedback (id, org_id, member_id, candidate_member_id, context_type, context_id, feedback, created_by_user_id)
       VALUES (?, ?, ?, ?, 'pursuit', ?, 'introduction_requested', ?)`,
      [crypto.randomUUID(), m.orgId, m.id, target, id, m.userId]
    );
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "partner.introduction", `Introduction requested with ${visible.business_name}.`);
    return `Introduction requested with ${visible.business_name}.`;
  });
}

// ---------------------------------------------------------------------------
// E. Invitations
// ---------------------------------------------------------------------------

const INVITE_DAYS = 14;

export async function sendInvitation(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(ws(id, "invitations"), async () => {
    const m = await actingMember();
    const { pursuit } = await requireTeamCapability(id, m, "invite");
    if (!isRecruitable(pursuit.status)) throw new UserError("This pursuit is no longer recruiting.");
    if (pursuit.opportunity_id) {
      const opp = await loadOpenOpportunity(pursuit.opportunity_id, m.orgId);
      if (!opp || opportunityClosed(opp)) throw new UserError("The linked opportunity is closed; new invitations are disabled.");
    }
    const asDraft = str(formData, "intent") === "draft";
    const idem = str(formData, "idempotencyKey", 80);
    if (!idem) throw new UserError("Missing submission key; reload the page and try again.");
    const already = await queryOne<{ status: string }>("SELECT status FROM team_invitations WHERE idempotency_key = ?", [idem]);
    if (already) return "Invitation already recorded (duplicate submission ignored).";

    const roleRaw = str(formData, "requestedRole");
    const role = (TEAM_ROLES as string[]).includes(roleRaw) && roleRaw !== "owner" ? roleRaw : "contributor";
    const targetMember = optStr(formData, "memberId", 36);
    const email = optStr(formData, "email", 255)?.toLowerCase() ?? null;
    let businessName: string | null = optStr(formData, "businessName", 255);
    let recipientEmail: string | null = null;

    if (targetMember) {
      const t = await queryOne<{ business_name: string; email: string | null }>(
        `SELECT mb.business_name, mb.email FROM members mb LEFT JOIN business_profiles bp ON bp.member_id = mb.id
         WHERE mb.id = ? AND mb.org_id = ? AND mb.status = 'active'
           AND COALESCE(bp.visibility_level, 'members_only') <> 'private'`,
        [targetMember, m.orgId]
      );
      if (!t || targetMember === m.id) throw new UserError("That business cannot be invited.");
      const onTeam = await queryOne("SELECT id FROM team_members WHERE pursuit_id = ? AND member_id = ? AND status = 'active'", [id, targetMember]);
      if (onTeam) throw new UserError(`${t.business_name} is already on the team.`);
      businessName = t.business_name;
      recipientEmail = t.email;
    } else if (email) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new UserError("Enter a valid email address.");
      if (!asDraft && formData.get("confirmExternal") !== "on") {
        throw new UserError("Tick the confirmation box to send an invitation outside EVOALLIANCE, or save it as a draft.");
      }
      recipientEmail = email;
    } else {
      throw new UserError("Choose a member business or enter an email address.");
    }

    const respondByLocal = optStr(formData, "respondBy", 20);
    const respondBy = respondByLocal ? zonedLocalToUtc(respondByLocal, pursuit.deadline_tz || "America/Chicago") : null;
    const expires = respondBy ?? new Date(Date.now() + INVITE_DAYS * 86_400_000);
    // Drafts get their link when sent (sendDraftInvitation), so none is stored now.
    const token = !targetMember && !asDraft ? crypto.randomBytes(32).toString("base64url") : null;
    const reqIds = formData.getAll("requirementIds").map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
    if (reqIds.length > 0) {
      const valid = await query<{ id: string }>(
        `SELECT id FROM team_requirements WHERE pursuit_id = ? AND id IN (${reqIds.map(() => "?").join(",")})`,
        [id, ...reqIds]
      );
      if (valid.length !== reqIds.length) throw new UserError("One of the selected requirements is not on this pursuit.");
    }

    const inviteId = crypto.randomUUID();
    try {
      await execute(
        `INSERT INTO team_invitations (id, pursuit_id, invited_member_id, invited_email, invited_business_name, requested_role,
           team_role_label, responsibilities, respond_by, qualifications, opportunity_summary, personal_message,
           requirement_ids_json, status, token_hash, expires_at, idempotency_key, external_send_confirmed, sent_at, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          inviteId, id, targetMember, targetMember ? null : email, businessName, role,
          optStr(formData, "teamRoleLabel", 160), optStr(formData, "responsibilities"), respondBy,
          optStr(formData, "qualifications"),
          optStr(formData, "opportunitySummary") ?? (pursuit.scope ? pursuit.scope.slice(0, 1500) : null),
          optStr(formData, "personalMessage"), JSON.stringify(reqIds),
          asDraft ? "draft" : "pending", token ? hashToken(token) : null, expires, idem,
          !targetMember && !asDraft ? 1 : 0, asDraft ? null : new Date(), m.userId,
        ]
      );
    } catch (e) {
      if (isDupError(e)) throw new UserError(`${businessName ?? email} already has an open invitation to this team.`);
      throw e;
    }

    if (!asDraft) await deliverInvitation(inviteId, token, recipientEmail, m, pursuit.title, !!targetMember);
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, asDraft ? "invitation.draft" : "invitation.sent",
      `${asDraft ? "Draft invitation for" : "Invitation sent to"} ${businessName ?? email}.`);
    return asDraft ? "Draft invitation saved." : `Invitation sent to ${businessName ?? email}.${isEmailSandboxed() ? " (Email delivery is sandboxed in this environment.)" : ""}`;
  });
}

async function deliverInvitation(
  inviteId: string,
  token: string | null,
  to: string | null,
  m: CurrentMember,
  title: string,
  isMember: boolean
) {
  if (!to) return;
  const site = process.env.NEXT_PUBLIC_SITE_URL || "";
  const link = isMember ? `${site}/portal/teams/invitations/${inviteId}` : `${site}/portal/teams/invite/${token}`;
  await sendPlatformEmail({
    orgId: m.orgId,
    to,
    subject: `EVOALLIANCE: ${m.businessName} invited you to join a team for "${title}"`,
    textBody: `${m.businessName} invited your business to join the team pursuing "${title}".\n\nReview the role, responsibilities and deadline, ask questions, then accept or decline:\n${link}\n\n${isMember ? "" : "This link is single-use and expires. You will need to sign in or create an EVOALLIANCE account using this email address.\n\n"}Joining a team does not create a contract or establish procurement eligibility.`,
    category: "invite",
  });
}

export async function sendDraftInvitation(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const inviteId = str(formData, "invitationId", 36);
  await runAndReturn(ws(id, "invitations"), async () => {
    const m = await actingMember();
    const { pursuit } = await requireTeamCapability(id, m, "invite");
    const inv = await queryOne<{ invited_member_id: string | null; invited_email: string | null; invited_business_name: string | null }>(
      "SELECT invited_member_id, invited_email, invited_business_name FROM team_invitations WHERE id = ? AND pursuit_id = ? AND status = 'draft'",
      [inviteId, id]
    );
    if (!inv) throw new UserError("Draft not found.");
    if (!inv.invited_member_id && formData.get("confirmExternal") !== "on") {
      throw new UserError("Tick the confirmation box to send an invitation outside EVOALLIANCE.");
    }
    const token = inv.invited_member_id ? null : crypto.randomBytes(32).toString("base64url");
    const r = await execute(
      `UPDATE team_invitations SET status = 'pending', sent_at = NOW(), token_hash = ?, external_send_confirmed = ?,
         expires_at = GREATEST(COALESCE(expires_at, NOW()), NOW() + INTERVAL ${INVITE_DAYS} DAY)
       WHERE id = ? AND status = 'draft'`,
      [token ? hashToken(token) : null, inv.invited_member_id ? 0 : 1, inviteId]
    );
    if (r.affectedRows === 0) throw new UserError("Draft was already sent.");
    let to = inv.invited_email;
    if (inv.invited_member_id) to = (await queryOne<{ email: string | null }>("SELECT email FROM members WHERE id = ?", [inv.invited_member_id]))?.email ?? null;
    await deliverInvitation(inviteId, token, to, m, pursuit.title, !!inv.invited_member_id);
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "invitation.sent", `Invitation sent to ${inv.invited_business_name ?? inv.invited_email}.`);
    return "Invitation sent.";
  });
}

export async function withdrawInvitation(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const inviteId = str(formData, "invitationId", 36);
  await runAndReturn(ws(id, "invitations"), async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "invite");
    // Atomic: only an open invitation can be withdrawn. If the recipient
    // accepted first, this affects 0 rows and reports that instead.
    const r = await execute(
      "UPDATE team_invitations SET status = 'withdrawn', responded_at = NOW() WHERE id = ? AND pursuit_id = ? AND status IN ('draft','pending','viewed')",
      [inviteId, id]
    );
    if (r.affectedRows === 0) throw new UserError("This invitation is no longer open (it may already have been accepted or declined).");
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "invitation.withdrawn", "Invitation withdrawn.");
    return "Invitation withdrawn.";
  });
}

type InviteRow = {
  id: string;
  pursuit_id: string;
  invited_member_id: string | null;
  invited_email: string | null;
  requested_role: TeamRole;
  team_role_label: string | null;
  responsibilities: string | null;
  requirement_ids_json: unknown;
  status: InvitationStatus;
  expires_at: Date | null;
  token_used_at: Date | null;
};

/**
 * Accepts or declines inside one transaction with the invitation row locked,
 * so simultaneous accept/withdraw and repeated accepts resolve to exactly one
 * outcome and at most one membership.
 */
async function respondCore(
  inviteId: string,
  m: CurrentMember,
  decision: "accept" | "decline",
  reason: string | null,
  viaToken: boolean
): Promise<{ pursuitId: string; message: string }> {
  return transaction(async (conn) => {
    const [rows] = await conn.query("SELECT * FROM team_invitations WHERE id = ? FOR UPDATE", [inviteId]);
    const inv = (rows as InviteRow[])[0];
    if (!inv) throw new UserError("Invitation not found.");
    if (!viaToken && inv.invited_member_id !== m.id) throw new UserError("This invitation is addressed to a different business.");
    const status = effectiveInvitationStatus(inv.status, inv.expires_at);
    if (status === "accepted" && decision === "accept") {
      return { pursuitId: inv.pursuit_id, message: "You have already accepted this invitation." };
    }
    if (status === "expired") {
      await conn.execute("UPDATE team_invitations SET status = 'expired' WHERE id = ? AND status IN ('pending','viewed')", [inviteId]);
      throw new UserError("This invitation has expired. Ask the team lead to send a new one.");
    }
    if (!["pending", "viewed"].includes(status)) throw new UserError(`This invitation is ${status} and can no longer be answered.`);
    const [pRows] = await conn.query("SELECT status, title, owner_member_id FROM team_pursuits WHERE id = ? AND org_id = ? FOR UPDATE", [inv.pursuit_id, m.orgId]);
    const p = (pRows as { status: PursuitStatus; title: string; owner_member_id: string }[])[0];
    if (!p) throw new UserError("Team not found.");

    if (decision === "decline") {
      await conn.execute(
        "UPDATE team_invitations SET status = 'declined', responded_at = NOW(), responded_by_user_id = ?, decline_reason = ? WHERE id = ?",
        [m.userId, reason, inviteId]
      );
      await conn.execute(
        "INSERT INTO team_activity (id, pursuit_id, actor_user_id, actor_member_id, action, summary) VALUES (?, ?, ?, ?, 'invitation.declined', ?)",
        [crypto.randomUUID(), inv.pursuit_id, m.userId, m.id, `${m.businessName} declined the invitation.`]
      );
      return { pursuitId: inv.pursuit_id, message: "Invitation declined." };
    }
    if (!isRecruitable(p.status)) throw new UserError("This team is no longer accepting members.");
    if (p.owner_member_id === m.id) throw new UserError("Your business already leads this team.");

    await conn.execute(
      `INSERT INTO team_members (id, pursuit_id, member_id, role, team_role_label, responsibilities, status, joined_via_invitation_id)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?)
       ON DUPLICATE KEY UPDATE status = 'active', role = VALUES(role), team_role_label = VALUES(team_role_label),
         responsibilities = VALUES(responsibilities), joined_via_invitation_id = VALUES(joined_via_invitation_id),
         joined_at = IF(status = 'active', joined_at, NOW()), ended_at = NULL`,
      [crypto.randomUUID(), inv.pursuit_id, m.id, inv.requested_role, inv.team_role_label, inv.responsibilities, inviteId]
    );
    await conn.execute(
      `UPDATE team_invitations SET status = 'accepted', responded_at = NOW(), responded_by_user_id = ?,
         invited_member_id = COALESCE(invited_member_id, ?), token_used_at = IF(token_hash IS NULL, NULL, NOW())
       WHERE id = ?`,
      [m.userId, m.id, inviteId]
    );
    // Requirements named in the invitation become claims awaiting review:
    // acceptance alone never confirms coverage.
    for (const reqId of parseStringArrayJson(inv.requirement_ids_json)) {
      await conn.execute(
        `INSERT IGNORE INTO team_requirement_coverage (id, pursuit_id, requirement_id, member_id, status, evidence_note, claimed_by_user_id)
         SELECT ?, ?, r.id, ?, 'claimed', 'Proposed in accepted invitation', ? FROM team_requirements r WHERE r.id = ? AND r.pursuit_id = ?`,
        [crypto.randomUUID(), inv.pursuit_id, m.id, m.userId, reqId, inv.pursuit_id]
      );
    }
    await conn.execute(
      "INSERT INTO team_activity (id, pursuit_id, actor_user_id, actor_member_id, action, summary) VALUES (?, ?, ?, ?, 'member.joined', ?)",
      [crypto.randomUUID(), inv.pursuit_id, m.userId, m.id, `${m.businessName} accepted and joined as ${inv.team_role_label ?? inv.requested_role}.`]
    );
    return { pursuitId: inv.pursuit_id, message: `You joined the team for "${p.title}".` };
  });
}

export async function respondToInvitation(formData: FormData) {
  const inviteId = str(formData, "invitationId", 36);
  const decision = str(formData, "decision") === "accept" ? "accept" : "decline";
  await runAndReturn(`/portal/teams/invitations/${inviteId}`, async () => {
    const m = await actingMember();
    const r = await respondCore(inviteId, m, decision, optStr(formData, "reason", 500), false);
    return decision === "accept" ? { notice: r.message, redirectTo: ws(r.pursuitId, "overview") } : r.message;
  });
}

/** External single-use link: signed-in recipient whose email matches. */
export async function acceptExternalInvitation(formData: FormData) {
  const token = str(formData, "token", 200);
  const decision = str(formData, "decision") === "accept" ? "accept" : "decline";
  await runAndReturn("/portal/teams", async () => {
    const m = await actingMember();
    const inv = await queryOne<{ id: string; invited_email: string | null; token_used_at: Date | null; invited_member_id: string | null }>(
      "SELECT id, invited_email, token_used_at, invited_member_id FROM team_invitations WHERE token_hash = ?",
      [hashToken(token)]
    );
    if (!inv || !inv.invited_email) throw new UserError("This invitation link is invalid.");
    if (inv.token_used_at) throw new UserError("This invitation link has already been used.");
    const userEmail = (await queryOne<{ email: string }>("SELECT email FROM users WHERE id = ?", [m.userId]))?.email?.toLowerCase();
    if (userEmail !== inv.invited_email.toLowerCase()) {
      throw new UserError("Sign in with the email address the invitation was sent to.");
    }
    const r = await respondCore(inv.id, m, decision, null, true);
    return decision === "accept" ? { notice: r.message, redirectTo: ws(r.pursuitId, "overview") } : r.message;
  });
}

export async function postInvitationMessage(formData: FormData) {
  const inviteId = str(formData, "invitationId", 36);
  const back = safeReturn(formData.get("returnTo"), `/portal/teams/invitations/${inviteId}`);
  await runAndReturn(back, async () => {
    const m = await actingMember();
    const body = str(formData, "body", 2000);
    if (body.length < 2) throw new UserError("Write a message.");
    const inv = await queryOne<{ pursuit_id: string; invited_member_id: string | null }>(
      "SELECT pursuit_id, invited_member_id FROM team_invitations WHERE id = ?",
      [inviteId]
    );
    if (!inv) throw new UserError("Invitation not found.");
    const access = await getTeamAccess(inv.pursuit_id, m);
    const isRecipient = inv.invited_member_id === m.id;
    const isManager = access?.role === "owner" || access?.role === "administrator";
    if (!isRecipient && !isManager) throw new UserError("You cannot post on this invitation.");
    await execute(
      "INSERT INTO team_invitation_messages (id, invitation_id, author_member_id, author_user_id, body) VALUES (?, ?, ?, ?, ?)",
      [crypto.randomUUID(), inviteId, m.id, m.userId, body]
    );
    return "Message sent.";
  });
}

// ---------------------------------------------------------------------------
// Find a team to join: applications
// ---------------------------------------------------------------------------

export async function applyToTeam(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(`/portal/teams/${id}/join`, async () => {
    const m = await actingMember();
    const p = await queryOne<{ owner_member_id: string; recruitment_open: number; visibility: string; status: PursuitStatus; opportunity_id: string | null; title: string }>(
      "SELECT owner_member_id, recruitment_open, visibility, status, opportunity_id, title FROM team_pursuits WHERE id = ? AND org_id = ?",
      [id, m.orgId]
    );
    if (!p || p.visibility === "private" || p.recruitment_open !== 1) throw new UserError("This team is not accepting applications.");
    if (!isRecruitable(p.status)) throw new UserError("This team is no longer accepting applications.");
    if (p.opportunity_id) {
      const opp = await loadOpenOpportunity(p.opportunity_id, m.orgId);
      if (!opp || opportunityClosed(opp)) throw new UserError("The opportunity has closed, so new applications are not accepted.");
    }
    const onTeam = await queryOne("SELECT id FROM team_members WHERE pursuit_id = ? AND member_id = ? AND status = 'active'", [id, m.id]);
    if (onTeam) throw new UserError("Your business is already on this team.");
    const reqId = optStr(formData, "requirementId", 36);
    if (reqId) {
      const ok = await queryOne("SELECT id FROM team_requirements WHERE id = ? AND pursuit_id = ?", [reqId, id]);
      if (!ok) throw new UserError("That role is not on this team.");
    }
    try {
      await execute(
        `INSERT INTO team_applications (id, pursuit_id, applicant_member_id, requirement_id, proposed_role_label, message, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), id, m.id, reqId, optStr(formData, "roleLabel", 160), optStr(formData, "message", 2000), m.userId]
      );
    } catch (e) {
      if (isDupError(e)) throw new UserError("You already have a pending application to this team.");
      throw e;
    }
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "application.received", `${m.businessName} applied to join.`);
    const owner = await queryOne<{ email: string | null }>("SELECT email FROM members WHERE id = ?", [p.owner_member_id]);
    if (owner?.email) {
      await sendPlatformEmail({
        orgId: m.orgId,
        to: owner.email,
        subject: `EVOALLIANCE: ${m.businessName} applied to join "${p.title}"`,
        textBody: `Review the application in your team workspace: /portal/teams/${id}?tab=invitations`,
        category: "connection_request",
      });
    }
    return "Application sent. The team lead will review it.";
  });
}

export async function reviewApplication(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const appId = str(formData, "applicationId", 36);
  const accept = str(formData, "decision") === "accept";
  await runAndReturn(ws(id, "invitations"), async () => {
    const m = await actingMember();
    const { pursuit } = await requireTeamCapability(id, m, "invite");
    if (accept && !isRecruitable(pursuit.status)) throw new UserError("This pursuit is no longer recruiting.");
    const roleRaw = str(formData, "role");
    const role = (TEAM_ROLES as string[]).includes(roleRaw) && roleRaw !== "owner" ? roleRaw : "contributor";
    const msg = await transaction(async (conn) => {
      const [rows] = await conn.query(
        "SELECT a.*, mb.business_name FROM team_applications a INNER JOIN members mb ON mb.id = a.applicant_member_id WHERE a.id = ? AND a.pursuit_id = ? FOR UPDATE",
        [appId, id]
      );
      const app = (rows as { status: string; applicant_member_id: string; business_name: string; proposed_role_label: string | null; requirement_id: string | null }[])[0];
      if (!app) throw new UserError("Application not found.");
      if (app.status !== "pending") throw new UserError(`Application already ${app.status}.`);
      await conn.execute("UPDATE team_applications SET status = ?, reviewed_by_user_id = ?, reviewed_at = NOW() WHERE id = ?", [accept ? "accepted" : "declined", m.userId, appId]);
      if (accept) {
        await conn.execute(
          `INSERT INTO team_members (id, pursuit_id, member_id, role, team_role_label, status) VALUES (?, ?, ?, ?, ?, 'active')
           ON DUPLICATE KEY UPDATE status = 'active', role = VALUES(role), ended_at = NULL`,
          [crypto.randomUUID(), id, app.applicant_member_id, role, app.proposed_role_label]
        );
        if (app.requirement_id) {
          await conn.execute(
            `INSERT IGNORE INTO team_requirement_coverage (id, pursuit_id, requirement_id, member_id, status, evidence_note)
             VALUES (?, ?, ?, ?, 'claimed', 'Proposed in accepted application')`,
            [crypto.randomUUID(), id, app.requirement_id, app.applicant_member_id]
          );
        }
      }
      return `${app.business_name}'s application ${accept ? "accepted" : "declined"}.`;
    });
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "application.reviewed", msg);
    return msg;
  });
}

// ---------------------------------------------------------------------------
// Membership management
// ---------------------------------------------------------------------------

export async function changeMemberRole(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(ws(id, "members"), async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "manage_members");
    const target = str(formData, "memberId", 36);
    const roleRaw = str(formData, "role");
    if (!(TEAM_ROLES as string[]).includes(roleRaw) || roleRaw === "owner") throw new UserError("Choose a valid role.");
    const r = await execute(
      "UPDATE team_members SET role = ?, team_role_label = COALESCE(?, team_role_label) WHERE pursuit_id = ? AND member_id = ? AND status = 'active' AND role <> 'owner'",
      [roleRaw, optStr(formData, "teamRoleLabel", 160), id, target]
    );
    if (r.affectedRows === 0) throw new UserError("Member not found (the lead's role cannot be changed).");
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "member.role", `Role changed to ${roleRaw}.`);
    return "Role updated.";
  });
}

export async function removeTeamMember(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(ws(id, "members"), async () => {
    const m = await actingMember();
    const target = str(formData, "memberId", 36);
    const leaving = target === m.id;
    if (leaving) {
      const access = await getTeamAccess(id, m);
      if (!access?.role) throw new UserError("You are not on this team.");
      if (access.role === "owner") throw new UserError("The lead business cannot leave its own team; archive or withdraw the pursuit instead.");
    } else {
      await requireTeamCapability(id, m, "manage_members");
    }
    const name = (await queryOne<{ business_name: string }>("SELECT business_name FROM members WHERE id = ?", [target]))?.business_name ?? "Member";
    // History is retained: the row is marked removed/left, never deleted.
    const r = await execute(
      "UPDATE team_members SET status = ?, ended_at = NOW() WHERE pursuit_id = ? AND member_id = ? AND status = 'active' AND role <> 'owner'",
      [leaving ? "left" : "removed", id, target]
    );
    if (r.affectedRows === 0) throw new UserError("Member not found (the lead business cannot be removed).");
    await execute("UPDATE team_tasks SET assignee_member_id = NULL, assignee_name = CONCAT(COALESCE(assignee_name, ''), ' (former member)') WHERE pursuit_id = ? AND assignee_member_id = ? AND status <> 'done'", [id, target]);
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, leaving ? "member.left" : "member.removed",
      leaving ? `${name} left the team.` : `${name} was removed from the team. Their coverage no longer counts.`);
    await logAuditEvent({ orgId: m.orgId, actorUserId: m.userId, actorMemberId: m.id, action: leaving ? "team.member_left" : "team.member_removed", entityType: "team_pursuit", entityId: id, metadata: { target } });
    return leaving ? { notice: "You left the team.", redirectTo: "/portal/teams" } : `${name} removed. Coverage recalculated.`;
  });
}

// ---------------------------------------------------------------------------
// Matching feedback (dashboard / matchmaking)
// ---------------------------------------------------------------------------

export async function recordMatchFeedback(formData: FormData) {
  const back = safeReturn(formData.get("returnTo"), "/portal/connections");
  await runAndReturn(back, async () => {
    const m = await actingMember();
    const target = str(formData, "candidateMemberId", 36);
    const fb = str(formData, "feedback");
    const allowed = ["relevant", "unsuitable", "already_connected", "introduction_requested", "meeting_held", "collaboration_started", "dismissed"];
    if (!allowed.includes(fb)) throw new UserError("Unknown feedback.");
    const cand = await queryOne("SELECT id FROM members WHERE id = ? AND org_id = ?", [target, m.orgId]);
    if (!cand || target === m.id) throw new UserError("Business not found.");
    const ctxType = str(formData, "contextType") === "pursuit" ? "pursuit" : "strategic";
    const ctxId = ctxType === "pursuit" ? str(formData, "contextId", 36) : "";
    await execute(
      `INSERT IGNORE INTO match_feedback (id, org_id, member_id, candidate_member_id, context_type, context_id, feedback, note, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), m.orgId, m.id, target, ctxType, ctxId, fb, optStr(formData, "note", 500), m.userId]
    );
    return "Thanks, feedback saved.";
  });
}
