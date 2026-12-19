"use server";

import crypto from "crypto";
import path from "path";
import fs from "fs/promises";
import { execute, queryOne, transaction } from "@/lib/db/mysql";
import { requireMember, type CurrentMember } from "@/lib/auth/session";
import { getTeamAccess, requireTeamCapability } from "@/lib/teams/access";
import {
  UserError,
  isDupError,
  runAndReturn,
  logTeamActivity,
  str,
  optStr,
  optMoney,
  currencyOf,
} from "@/lib/teams/action-helpers";
import { teamCan, canTransition, type TeamRole } from "@/lib/services/team-permissions";
import { zonedLocalToUtc } from "@/lib/time";
import { sendPlatformEmail } from "@/lib/services/notifications";

const ws = (id: string, tab: string) => `/portal/teams/${id}?tab=${tab}`;

async function actingMember(): Promise<CurrentMember> {
  const m = await requireMember();
  if (!m.canActForBusiness) throw new UserError("Billing-only representatives cannot act for this business in teams.");
  return m;
}

async function assertActiveMember(pursuitId: string, memberId: string | null) {
  if (!memberId) return;
  const ok = await queryOne("SELECT id FROM team_members WHERE pursuit_id = ? AND member_id = ? AND status = 'active'", [pursuitId, memberId]);
  if (!ok) throw new UserError("Assignees and reviewers must be active team members.");
}

// ---------------------------------------------------------------------------
// Tasks, proposal sections and milestones
// ---------------------------------------------------------------------------

export async function createTask(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(ws(id, "tasks"), async () => {
    const m = await actingMember();
    const { pursuit } = await requireTeamCapability(id, m, "manage_tasks");
    const title = str(formData, "title", 255);
    if (title.length < 2) throw new UserError("Give the task a title.");
    const kindRaw = str(formData, "kind");
    const kind = ["task", "proposal_section", "milestone"].includes(kindRaw) ? kindRaw : "task";
    const assignee = optStr(formData, "assigneeMemberId", 36);
    const reviewer = optStr(formData, "reviewerMemberId", 36);
    await assertActiveMember(id, assignee);
    await assertActiveMember(id, reviewer);
    const dependsOn = optStr(formData, "dependsOnTaskId", 36);
    if (dependsOn) {
      const dep = await queryOne("SELECT id FROM team_tasks WHERE id = ? AND pursuit_id = ?", [dependsOn, id]);
      if (!dep) throw new UserError("The dependency must be a task on this team.");
    }
    const dueLocal = optStr(formData, "dueAt", 20);
    const due = dueLocal ? zonedLocalToUtc(dueLocal, pursuit.deadline_tz || "America/Chicago") : null;
    const taskId = crypto.randomUUID();
    await execute(
      `INSERT INTO team_tasks (id, pursuit_id, kind, title, description, assignee_member_id, assignee_name, reviewer_member_id,
         due_at, depends_on_task_id, reminder_at, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        taskId, id, kind, title, optStr(formData, "description"), assignee, optStr(formData, "assigneeName", 255), reviewer,
        due, dependsOn, due ? new Date(due.getTime() - 2 * 86_400_000) : null, m.userId,
      ]
    );
    if (assignee) {
      const a = await queryOne<{ email: string | null }>("SELECT email FROM members WHERE id = ?", [assignee]);
      if (a?.email && assignee !== m.id) {
        await sendPlatformEmail({
          orgId: m.orgId,
          to: a.email,
          subject: `EVOALLIANCE: New ${kind.replace("_", " ")} assigned on "${pursuit.title}"`,
          textBody: `${m.businessName} assigned "${title}" to your business.\n\nOpen the workspace: /portal/teams/${id}?tab=tasks`,
          category: "system",
        });
      }
    }
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "task.created", `${kind === "proposal_section" ? "Proposal section" : kind === "milestone" ? "Milestone" : "Task"} added: ${title}.`);
    return "Saved.";
  });
}

export async function updateTaskStatus(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const taskId = str(formData, "taskId", 36);
  await runAndReturn(ws(id, "tasks"), async () => {
    const m = await actingMember();
    const access = await getTeamAccess(id, m);
    if (!access?.role) throw new UserError("You are not on this team.");
    const task = await queryOne<{ title: string; assignee_member_id: string | null; depends_on_task_id: string | null; status: string; reviewer_member_id: string | null }>(
      "SELECT title, assignee_member_id, depends_on_task_id, status, reviewer_member_id FROM team_tasks WHERE id = ? AND pursuit_id = ?",
      [taskId, id]
    );
    if (!task) throw new UserError("Task not found.");
    const isManager = teamCan(access.role, "manage_tasks");
    const isAssignee = task.assignee_member_id === m.id && teamCan(access.role, "update_assigned_task");
    if (!isManager && !isAssignee) throw new UserError("Only the assigned business or a manager can update this task.");
    const to = str(formData, "status");
    if (!["todo", "in_progress", "in_review", "done"].includes(to)) throw new UserError("Unknown status.");
    if (to === "done" && task.depends_on_task_id) {
      const dep = await queryOne<{ status: string; title: string }>("SELECT status, title FROM team_tasks WHERE id = ?", [task.depends_on_task_id]);
      if (dep && dep.status !== "done") throw new UserError(`Finish "${dep.title}" first; this task depends on it.`);
    }
    if (to === "done" && task.reviewer_member_id && !isManager) {
      throw new UserError("This item needs review; set it to In review instead.");
    }
    await execute(
      `UPDATE team_tasks SET status = ?, completed_at = IF(? = 'done', NOW(), NULL),
         review_status = IF(? = 'in_review', 'requested', review_status) WHERE id = ?`,
      [to, to, to, taskId]
    );
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "task.status", `"${task.title}" moved to ${to.replace("_", " ")}.`);
    return "Task updated.";
  });
}

export async function reviewTask(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const taskId = str(formData, "taskId", 36);
  const approve = str(formData, "decision") === "approve";
  await runAndReturn(ws(id, "tasks"), async () => {
    const m = await actingMember();
    const access = await getTeamAccess(id, m);
    const task = await queryOne<{ title: string; reviewer_member_id: string | null }>(
      "SELECT title, reviewer_member_id FROM team_tasks WHERE id = ? AND pursuit_id = ?",
      [taskId, id]
    );
    if (!task) throw new UserError("Task not found.");
    const allowed =
      !!access?.role &&
      teamCan(access.role, "review") &&
      (task.reviewer_member_id === m.id || teamCan(access.role, "manage_tasks"));
    if (!allowed) throw new UserError("You are not a reviewer for this item.");
    await execute(
      `UPDATE team_tasks SET review_status = ?, reviewed_by_user_id = ?, reviewed_at = NOW(),
         status = IF(? = 'approved', 'done', 'in_progress'), completed_at = IF(? = 'approved', NOW(), NULL)
       WHERE id = ?`,
      [approve ? "approved" : "changes_requested", m.userId, approve ? "approved" : "x", approve ? "approved" : "x", taskId]
    );
    const note = optStr(formData, "comment", 2000);
    if (note) {
      await execute(
        "INSERT INTO team_comments (id, pursuit_id, task_id, author_member_id, author_user_id, author_name, body) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [crypto.randomUUID(), id, taskId, m.id, m.userId, `${m.userName} (${m.businessName})`, note]
      );
    }
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "task.reviewed", `"${task.title}" ${approve ? "approved" : "returned with changes"} by ${m.businessName}.`);
    return approve ? "Approved." : "Changes requested.";
  });
}

export async function addComment(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const taskId = optStr(formData, "taskId", 36);
  await runAndReturn(ws(id, taskId ? "tasks" : "discussion"), async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "comment");
    const body = str(formData, "body", 4000);
    if (body.length < 1) throw new UserError("Write a message.");
    if (taskId) {
      const t = await queryOne("SELECT id FROM team_tasks WHERE id = ? AND pursuit_id = ?", [taskId, id]);
      if (!t) throw new UserError("Task not found.");
    }
    await execute(
      "INSERT INTO team_comments (id, pursuit_id, task_id, author_member_id, author_user_id, author_name, body) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [crypto.randomUUID(), id, taskId, m.id, m.userId, `${m.userName} (${m.businessName})`, body]
    );
    return "Posted.";
  });
}

// ---------------------------------------------------------------------------
// Versioned files with document-level permissions
// ---------------------------------------------------------------------------

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXT = new Set([".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv", ".png", ".jpg", ".jpeg", ".webp", ".md"]);
const TEAM_UPLOAD_DIR_NAME = "teams";

function teamUploadBase() {
  return path.resolve(process.cwd(), "uploads", TEAM_UPLOAD_DIR_NAME);
}

export async function uploadTeamFile(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(ws(id, "files"), async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "upload_file");
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Choose a file to upload.");
    if (file.size > MAX_FILE_BYTES) throw new UserError("Files are limited to 10 MB.");
    const ext = path.extname(file.name).toLowerCase();
    if (!ALLOWED_EXT.has(ext)) throw new UserError("Unsupported file type. Use PDF, Office, CSV/TXT/MD, PNG, JPG or WEBP.");

    const confidential = formData.get("confidentialPricing") === "on";
    const visRaw = str(formData, "visibility");
    // Confidential pricing is always restricted to the uploading business.
    const visibility = confidential ? "uploader_only" : ["team", "managers", "uploader_only"].includes(visRaw) ? visRaw : "team";
    const title = str(formData, "title", 255) || file.name;

    let logicalKey = optStr(formData, "replacesKey", 36);
    let version = 1;
    if (logicalKey) {
      const prev = await queryOne<{ v: number; uploaded_by_member_id: string; visibility: string }>(
        "SELECT MAX(version) AS v, MIN(uploaded_by_member_id) AS uploaded_by_member_id, MIN(visibility) AS visibility FROM team_files WHERE logical_key = ? AND pursuit_id = ?",
        [logicalKey, id]
      );
      if (!prev?.v) throw new UserError("The file you are replacing was not found.");
      if (prev.visibility === "uploader_only" && prev.uploaded_by_member_id !== m.id) throw new UserError("Only the owning business can add versions of a confidential file.");
      version = Number(prev.v) + 1;
    } else {
      logicalKey = crypto.randomUUID();
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const sha = crypto.createHash("sha256").update(buffer).digest("hex");
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
    const rel = `${id}/${crypto.randomUUID()}-${safeName}`;
    const base = teamUploadBase();
    const target = path.resolve(base, rel);
    if (!target.startsWith(base + path.sep)) throw new UserError("Invalid file destination.");
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
    try {
      await execute(
        `INSERT INTO team_files (id, pursuit_id, logical_key, version, title, file_path, file_name, file_size, content_type, sha256,
           visibility, is_confidential_pricing, include_in_package, uploaded_by_member_id, uploaded_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(), id, logicalKey, version, title, rel, file.name, file.size, file.type || "application/octet-stream", sha,
          visibility, confidential ? 1 : 0, !confidential && formData.get("includeInPackage") === "on" ? 1 : 0, m.id, m.userId,
        ]
      );
    } catch (e) {
      await fs.unlink(target).catch(() => {});
      if (isDupError(e)) throw new UserError("Someone uploaded a new version at the same time. Reload and try again.");
      throw e;
    }
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "file.uploaded",
      `${m.businessName} uploaded ${confidential ? "a confidential file" : `"${title}"`} (v${version}).`);
    return `Uploaded "${title}" v${version}.`;
  });
}

export async function decideTeamFile(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  const fileId = str(formData, "fileId", 36);
  await runAndReturn(ws(id, "files"), async () => {
    const m = await actingMember();
    await requireTeamCapability(id, m, "approve_files");
    const decision = str(formData, "decision");
    const f = await queryOne<{ title: string; visibility: string; version: number }>(
      "SELECT title, visibility, version FROM team_files WHERE id = ? AND pursuit_id = ?",
      [fileId, id]
    );
    if (!f) throw new UserError("File not found.");
    if (f.visibility === "uploader_only") throw new UserError("Confidential files are not approved or packaged by the team.");
    if (decision === "approve" || decision === "reject") {
      await execute("UPDATE team_files SET approval_status = ?, approved_by_user_id = ?, approved_at = NOW() WHERE id = ?", [decision === "approve" ? "approved" : "rejected", m.userId, fileId]);
    } else if (decision === "package") {
      await execute("UPDATE team_files SET include_in_package = 1 - include_in_package WHERE id = ?", [fileId]);
    } else {
      throw new UserError("Unknown action.");
    }
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "file.decision", `"${f.title}" v${f.version}: ${decision}.`);
    return "File updated.";
  });
}

// ---------------------------------------------------------------------------
// Outcome: award, member shares, receipts
// ---------------------------------------------------------------------------

export async function recordAward(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(ws(id, "outcome"), async () => {
    const m = await actingMember();
    const { pursuit } = await requireTeamCapability(id, m, "record_outcome");
    if (pursuit.kind === "alliance") throw new UserError("Ongoing alliances do not record awards.");
    if (!canTransition(pursuit.status, "awarded", pursuit.kind) && pursuit.status !== "awarded") {
      throw new UserError("Move the pursuit to Submitted or Under review before recording an award.");
    }
    const amount = optMoney(formData, "awardedAmount");
    if (amount === null || amount <= 0) throw new UserError("Enter the awarded amount.");
    const awardedAt = str(formData, "awardedAt", 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(awardedAt)) throw new UserError("Enter the award date.");
    const evidence = ["self_reported", "documented", "verified"].includes(str(formData, "evidenceStatus")) ? str(formData, "evidenceStatus") : "self_reported";
    if (evidence === "verified") throw new UserError("Only an EVOALLIANCE administrator can mark an award independently verified.");
    const ref = optStr(formData, "awardRef", 120);
    try {
      await transaction(async (conn) => {
        await conn.execute(
          `INSERT INTO pursuit_awards (id, org_id, pursuit_id, opportunity_id, award_ref, awarded_amount, currency, awarded_at,
             evidence_status, evidence_note, recorded_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), m.orgId, id, pursuit.opportunity_id, ref, amount, currencyOf(formData), awardedAt, evidence, optStr(formData, "evidenceNote", 500), m.userId]
        );
        if (pursuit.status !== "awarded") {
          const [r] = await conn.execute("UPDATE team_pursuits SET status = 'awarded', recruitment_open = 0 WHERE id = ? AND status = ?", [id, pursuit.status]);
          if ((r as { affectedRows: number }).affectedRows === 0) throw new UserError("The status changed meanwhile; reload and try again.");
          await conn.execute(
            `INSERT INTO team_status_history (id, pursuit_id, from_status, to_status, changed_by_user_id, changed_by_member_id, note)
             VALUES (?, ?, ?, 'awarded', ?, ?, 'Award recorded')`,
            [crypto.randomUUID(), id, pursuit.status, m.userId, m.id]
          );
        }
      });
    } catch (e) {
      if (isDupError(e)) throw new UserError(ref ? "An award with this reference is already recorded." : "An award is already recorded for this pursuit.");
      throw e;
    }
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "outcome.awarded", "Award recorded.");
    return "Award recorded. Team members can now record their shares and receipts.";
  });
}

async function loadAward(pursuitId: string) {
  return queryOne<{ id: string; currency: string; awarded_amount: string }>("SELECT id, currency, awarded_amount FROM pursuit_awards WHERE pursuit_id = ?", [pursuitId]);
}

export async function recordShare(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(ws(id, "outcome"), async () => {
    const m = await actingMember();
    const access = await getTeamAccess(id, m);
    if (!access?.role) throw new UserError("You are not on this team.");
    const target = str(formData, "memberId", 36) || m.id;
    // A firm records its own share; owner/administrators may record any member's.
    const manager = (["owner", "administrator"] as TeamRole[]).includes(access.role);
    if (target !== m.id && !manager) throw new UserError("You can only record your own business's share.");
    const onTeam = await queryOne("SELECT id FROM team_members WHERE pursuit_id = ? AND member_id = ?", [id, target]);
    if (!onTeam) throw new UserError("That business is not on this team.");
    const award = await loadAward(id);
    if (!award) throw new UserError("Record the award first.");
    const amount = optMoney(formData, "shareAmount");
    if (amount === null) throw new UserError("Enter the share amount.");
    const cur = currencyOf(formData);
    if (cur !== award.currency) throw new UserError(`Shares must use the award currency (${award.currency}).`);
    const others = await queryOne<{ s: string | null }>(
      "SELECT SUM(share_amount) AS s FROM award_member_shares WHERE award_id = ? AND member_id <> ?",
      [award.id, target]
    );
    if (Number(others?.s ?? 0) + amount > Number(award.awarded_amount) + 0.005) {
      throw new UserError("Recorded shares would exceed the award total.");
    }
    await execute(
      `INSERT INTO award_member_shares (id, award_id, member_id, share_amount, currency, evidence_status, recorded_by_user_id)
       VALUES (?, ?, ?, ?, ?, 'self_reported', ?)
       ON DUPLICATE KEY UPDATE share_amount = VALUES(share_amount), recorded_by_user_id = VALUES(recorded_by_user_id)`,
      [crypto.randomUUID(), award.id, target, amount, cur, m.userId]
    );
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "outcome.share", "A member share was recorded.");
    return "Share saved.";
  });
}

export async function recordReceipt(formData: FormData) {
  const id = str(formData, "pursuitId", 36);
  await runAndReturn(ws(id, "outcome"), async () => {
    const m = await actingMember();
    const access = await getTeamAccess(id, m);
    if (!access?.role) throw new UserError("You are not on this team.");
    const award = await loadAward(id);
    if (!award) throw new UserError("Record the award first.");
    const amount = optMoney(formData, "amount");
    if (amount === null || amount <= 0) throw new UserError("Enter the amount received.");
    const receivedAt = str(formData, "receivedAt", 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedAt)) throw new UserError("Enter the date received.");
    const idem = str(formData, "idempotencyKey", 80);
    if (!idem) throw new UserError("Missing submission key; reload and try again.");
    const evidence = str(formData, "evidenceStatus") === "documented" ? "documented" : "self_reported";
    try {
      // Receipts are always recorded for the active business itself.
      await execute(
        `INSERT INTO award_receipts (id, award_id, member_id, amount, currency, received_at, evidence_status, note, idempotency_key, recorded_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), award.id, m.id, amount, currencyOf(formData), receivedAt, evidence, optStr(formData, "note", 500), idem, m.userId]
      );
    } catch (e) {
      if (isDupError(e)) return "Receipt already recorded (duplicate submission ignored).";
      throw e;
    }
    await logTeamActivity(id, { userId: m.userId, memberId: m.id }, "outcome.receipt", `${m.businessName} recorded a payment received.`);
    return "Receipt recorded. It is visible only to your business.";
  });
}
