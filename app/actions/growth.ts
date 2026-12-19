"use server";

import { baselineSource } from "@/lib/alerts/run";

import crypto from "crypto";
import { requireMember, type CurrentMember } from "@/lib/auth/session";
import { execute, queryOne } from "@/lib/db/mysql";
import { loadProfileFacts } from "@/lib/growth/facts";
import { loadTaxonomy } from "@/lib/teams/data";
import { getTeamAccess } from "@/lib/teams/access";
import { computeAssessment, ASSESSMENT_STEPS, GOAL_OPTIONS, OBSTACLE_OPTIONS, type AssessmentAnswers } from "@/lib/services/growth-assessment";
import { UserError, runAndReturn, str, optStr, safeReturn } from "@/lib/teams/action-helpers";

async function actingMember(): Promise<CurrentMember> {
  const m = await requireMember();
  if (!m.canActForBusiness) throw new UserError("Billing-only representatives cannot change the growth plan.");
  return m;
}

function parseAnswers(raw: unknown): AssessmentAnswers {
  if (!raw) return {};
  try {
    const v = typeof raw === "string" ? JSON.parse(raw) : raw;
    return v && typeof v === "object" ? (v as AssessmentAnswers) : {};
  } catch {
    return {};
  }
}

/** Saves one step; answers persist after every step so the member can resume later. */
export async function saveAssessmentStep(formData: FormData) {
  const step = str(formData, "step", 40);
  const idx = ASSESSMENT_STEPS.findIndex((s) => s.key === step);
  await runAndReturn(`/portal/growth?step=${step}`, async () => {
    const m = await actingMember();
    if (idx < 0) throw new UserError("Unknown step.");
    const existing = await queryOne<{ id: string; answers_json: unknown }>(
      "SELECT id, answers_json FROM growth_assessments WHERE member_id = ? AND status = 'in_progress' ORDER BY started_at DESC LIMIT 1",
      [m.id]
    );
    const a = parseAnswers(existing?.answers_json);
    const pick = (k: string, allowed: Record<string, string>) => formData.getAll(k).map(String).filter((x) => x in allowed);
    switch (step) {
      case "services": a.services = str(formData, "services", 1000); if (!a.services) throw new UserError("List at least one product or service."); break;
      case "customers": a.customers = str(formData, "customers", 1000); if (!a.customers) throw new UserError("Describe who you serve."); break;
      case "goals": a.goals = pick("goals", GOAL_OPTIONS); if (a.goals.length === 0) throw new UserError("Choose at least one goal."); break;
      case "obstacles": a.obstacles = pick("obstacles", OBSTACLE_OPTIONS); break;
      case "projects": a.desiredProjects = str(formData, "desiredProjects", 1000); a.missingCapabilities = str(formData, "missingCapabilities", 1000); break;
      case "collaboration": {
        const c = str(formData, "collaboration");
        a.collaboration = (["lead", "join", "both", "alliance", "unsure"].includes(c) ? c : "unsure") as AssessmentAnswers["collaboration"];
        break;
      }
      case "interests": {
        const y = (k: string) => (["yes", "no", "skip"].includes(str(formData, k)) ? str(formData, k) : "skip") as "yes" | "no" | "skip";
        a.govconInterest = y("govconInterest");
        a.aiInterest = y("aiInterest");
        break;
      }
    }
    if (existing) {
      await execute("UPDATE growth_assessments SET answers_json = ? WHERE id = ?", [JSON.stringify(a), existing.id]);
    } else {
      await execute(
        "INSERT INTO growth_assessments (id, org_id, member_id, answers_json, status) VALUES (?, ?, ?, ?, 'in_progress')",
        [crypto.randomUUID(), m.orgId, m.id, JSON.stringify(a)]
      );
    }
    const next = ASSESSMENT_STEPS[idx + 1];
    return { notice: "Saved.", redirectTo: next ? `/portal/growth?step=${next.key}` : "/portal/growth?step=review" };
  });
}

/** Completes the assessment and (re)creates the assessment-sourced plan tasks. */
export async function completeAssessment() {
  await runAndReturn("/portal/growth", async () => {
    const m = await actingMember();
    const row = await queryOne<{ id: string; answers_json: unknown }>(
      "SELECT id, answers_json FROM growth_assessments WHERE member_id = ? AND status = 'in_progress' ORDER BY started_at DESC LIMIT 1",
      [m.id]
    );
    if (!row) throw new UserError("Start the assessment first.");
    const a = parseAnswers(row.answers_json);
    const missingRequired = ASSESSMENT_STEPS.filter((s) => !s.optional).filter((s) =>
      s.key === "services" ? !a.services : s.key === "customers" ? !a.customers : s.key === "goals" ? !a.goals?.length : s.key === "collaboration" ? !a.collaboration : false
    );
    if (missingRequired.length) return { notice: `Answer "${missingRequired[0].label}" to finish.`, redirectTo: `/portal/growth?step=${missingRequired[0].key}` };
    const { facts } = await loadProfileFacts(m);
    const result = computeAssessment(a, facts);
    await execute("UPDATE growth_assessments SET result_json = ?, status = 'complete', completed_at = NOW() WHERE id = ?", [JSON.stringify(result), row.id]);
    // Replace unfinished assessment tasks; keep manual tasks and completed history.
    await execute("DELETE FROM growth_plan_tasks WHERE member_id = ? AND source = 'assessment' AND status IN ('todo','in_progress')", [m.id]);
    for (const t of result.plan) {
      const due = new Date(Date.now() + t.dueInDays * 86_400_000).toISOString().slice(0, 10);
      await execute(
        `INSERT INTO growth_plan_tasks (id, org_id, member_id, week, title, detail, owner_name, due_date, status, link_href, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'todo', ?, 'assessment')`,
        [crypto.randomUUID(), m.orgId, m.id, t.week, t.title, t.detail, m.userName, due, t.linkHref]
      );
    }
    return { notice: "Your 30-day plan is ready.", redirectTo: "/portal/growth" };
  });
}

export async function restartAssessment() {
  await runAndReturn("/portal/growth?step=services", async () => {
    const m = await actingMember();
    const last = await queryOne<{ answers_json: unknown }>("SELECT answers_json FROM growth_assessments WHERE member_id = ? ORDER BY started_at DESC LIMIT 1", [m.id]);
    // Previous answers are carried forward so a retake is quick.
    await execute(
      "INSERT INTO growth_assessments (id, org_id, member_id, answers_json, status) VALUES (?, ?, ?, ?, 'in_progress')",
      [crypto.randomUUID(), m.orgId, m.id, JSON.stringify(parseAnswers(last?.answers_json))]
    );
    return "Assessment restarted with your previous answers filled in.";
  });
}

export async function updatePlanTask(formData: FormData) {
  await runAndReturn("/portal/growth#plan", async () => {
    const m = await actingMember();
    const id = str(formData, "taskId", 36);
    const status = str(formData, "status");
    if (!["todo", "in_progress", "done", "skipped"].includes(status)) throw new UserError("Unknown status.");
    const due = optStr(formData, "dueDate", 10);
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new UserError("Use a valid date.");
    const r = await execute(
      "UPDATE growth_plan_tasks SET status = ?, owner_name = COALESCE(?, owner_name), due_date = COALESCE(?, due_date) WHERE id = ? AND member_id = ?",
      [status, optStr(formData, "ownerName", 255), due, id, m.id]
    );
    if (r.affectedRows === 0) throw new UserError("Task not found.");
    return "Plan updated.";
  });
}

export async function addPlanTask(formData: FormData) {
  await runAndReturn("/portal/growth#plan", async () => {
    const m = await actingMember();
    const title = str(formData, "title", 255);
    if (title.length < 3) throw new UserError("Describe the task.");
    const due = optStr(formData, "dueDate", 10);
    await execute(
      `INSERT INTO growth_plan_tasks (id, org_id, member_id, week, title, owner_name, due_date, status, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'todo', 'manual')`,
      [crypto.randomUUID(), m.orgId, m.id, Math.max(1, Math.min(4, Number(str(formData, "week")) || 1)), title, optStr(formData, "ownerName", 255) ?? m.userName, due]
    );
    return "Task added.";
  });
}

/** A saved partner need, with opt-in alerts when a matching business joins. */
export async function savePartnerNeed(formData: FormData) {
  await runAndReturn("/portal/growth#need", async () => {
    const m = await actingMember();
    const taxonomy = await loadTaxonomy();
    const cap = optStr(formData, "capabilityId", 80);
    const description = str(formData, "description", 2000);
    if (!cap && description.length < 5) throw new UserError("Choose a capability or describe the partner you need.");
    const needId = crypto.randomUUID();
    await execute(
      `INSERT INTO partner_needs (id, org_id, member_id, capability_id, description, partner_type, alerts_opt_in, visibility, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
      [
        needId, m.orgId, m.id, cap && taxonomy.some((t) => t.id === cap) ? cap : null, description,
        optStr(formData, "partnerType", 80), formData.get("alerts") === "on" ? 1 : 0,
        str(formData, "visibility") === "members" ? "members" : "private",
      ]
    );
    // Businesses that already match are recorded as baseline; only businesses that add the capability later alert.
    await baselineSource("partner_need", needId);
    return "Partner need saved. If you turned alerts on, we will tell you when a matching business joins or adds this capability.";
  });
}

export async function closePartnerNeed(formData: FormData) {
  await runAndReturn("/portal/growth#need", async () => {
    const m = await actingMember();
    const r = await execute("UPDATE partner_needs SET status = ? WHERE id = ? AND member_id = ?", [str(formData, "status") === "fulfilled" ? "fulfilled" : "closed", str(formData, "needId", 36), m.id]);
    if (r.affectedRows === 0) throw new UserError("Need not found.");
    return "Updated.";
  });
}

/** Human-assisted help request routed to the chapter concierge queue. */
export async function requestConcierge(formData: FormData) {
  const back = safeReturn(formData.get("returnTo"), "/portal/growth#assist");
  await runAndReturn(back, async () => {
    const m = await actingMember();
    const kind = ["partner_search", "introduction", "pursuit_help", "profile_help", "other"].includes(str(formData, "kind")) ? str(formData, "kind") : "other";
    const description = str(formData, "description", 3000);
    if (description.length < 10) throw new UserError("Tell us a little more about what you need.");
    let pursuitId = optStr(formData, "pursuitId", 36);
    if (pursuitId) {
      const access = await getTeamAccess(pursuitId, m);
      if (!access?.role) pursuitId = null; // only link a team the member is on
    }
    const pilot = await queryOne("SELECT member_id FROM pilot_enrollments WHERE member_id = ?", [m.id]);
    await execute(
      `INSERT INTO concierge_requests (id, org_id, member_id, pursuit_id, kind, description, consent_to_share, status, is_pilot, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
      [crypto.randomUUID(), m.orgId, m.id, pursuitId, kind, description, formData.get("consent") === "on" ? 1 : 0, pilot ? 1 : 0, m.userId]
    );
    return "Request sent to the EVOALLIANCE team. You will hear back by message.";
  });
}

