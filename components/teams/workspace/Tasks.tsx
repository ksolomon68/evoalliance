import { query } from "@/lib/db/mysql";
import { createTask, updateTaskStatus, reviewTask, addComment } from "@/app/actions/team-workspace";
import { teamCan } from "@/lib/services/team-permissions";
import { formatInZone, nowMs } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { Field, SubmitButton, inputClass, EmptyState, StatePill } from "@/components/teams/ui";
import { activeMembers, nameOf, type WorkspaceCtx } from "./types";

type TaskRow = {
  id: string;
  kind: "task" | "proposal_section" | "milestone";
  title: string;
  description: string | null;
  assignee_member_id: string | null;
  assignee_name: string | null;
  reviewer_member_id: string | null;
  due_at: Date | null;
  depends_on_task_id: string | null;
  status: "todo" | "in_progress" | "in_review" | "done";
  review_status: "none" | "requested" | "approved" | "changes_requested";
};

type CommentRow = { id: string; task_id: string | null; author_name: string | null; body: string; created_at: Date };

const STATUS_LABEL = { todo: "To do", in_progress: "In progress", in_review: "In review", done: "Done" } as const;
const KIND_LABEL = { task: "Task", proposal_section: "Proposal section", milestone: "Milestone" } as const;

export async function TasksTab({ ctx }: { ctx: WorkspaceCtx }) {
  const p = ctx.pursuit;
  const tz = p.deadline_tz || "America/Chicago";
  const canManage = teamCan(ctx.role, "manage_tasks");
  const [tasks, comments] = await Promise.all([
    query<TaskRow>("SELECT * FROM team_tasks WHERE pursuit_id = ? ORDER BY status = 'done', due_at IS NULL, due_at, created_at", [p.id]),
    query<CommentRow>("SELECT id, task_id, author_name, body, created_at FROM team_comments WHERE pursuit_id = ? AND task_id IS NOT NULL ORDER BY created_at", [p.id]),
  ]);
  const members = activeMembers(ctx);
  const now = nowMs();
  const titleOf = (id: string | null) => tasks.find((t) => t.id === id)?.title ?? "";

  return (
    <div className="flex flex-col gap-6">
      {canManage && (
        <Card>
          <h2 className="font-display text-lg font-bold text-white">Add a task, proposal section or milestone</h2>
          <form action={createTask} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="pursuitId" value={p.id} />
            <Field label="Title" htmlFor="t-title"><input id="t-title" name="title" required minLength={2} maxLength={255} className={inputClass} /></Field>
            <Field label="Type" htmlFor="t-kind">
              <select id="t-kind" name="kind" className={inputClass}>
                <option value="task">Task</option><option value="proposal_section">Proposal section</option><option value="milestone">Milestone</option>
              </select>
            </Field>
            <Field label="Assigned business" htmlFor="t-assignee">
              <select id="t-assignee" name="assigneeMemberId" className={inputClass}>
                <option value="">Unassigned</option>
                {members.map((m) => <option key={m.member_id} value={m.member_id}>{m.business_name}</option>)}
              </select>
            </Field>
            <Field label="Contact person (optional)" htmlFor="t-person"><input id="t-person" name="assigneeName" maxLength={255} className={inputClass} /></Field>
            <Field label="Reviewer" htmlFor="t-reviewer">
              <select id="t-reviewer" name="reviewerMemberId" className={inputClass}>
                <option value="">No review needed</option>
                {members.map((m) => <option key={m.member_id} value={m.member_id}>{m.business_name}</option>)}
              </select>
            </Field>
            <Field label={`Due (${tz})`} htmlFor="t-due" hint="A reminder is scheduled two days before."><input id="t-due" name="dueAt" type="datetime-local" className={inputClass} /></Field>
            <Field label="Depends on" htmlFor="t-dep">
              <select id="t-dep" name="dependsOnTaskId" className={inputClass}>
                <option value="">Nothing</option>
                {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </Field>
            <Field label="Description" htmlFor="t-desc" className="sm:col-span-2"><textarea id="t-desc" name="description" rows={2} className={inputClass} /></Field>
            <div className="sm:col-span-2"><SubmitButton>Add</SubmitButton></div>
          </form>
        </Card>
      )}

      {tasks.length === 0 ? (
        <EmptyState title="No tasks yet">{canManage ? "Add proposal sections, milestones and tasks above." : "The team lead has not added tasks yet."}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {tasks.map((t) => {
            const overdue = t.due_at && t.status !== "done" && new Date(t.due_at).getTime() < now;
            const isAssignee = t.assignee_member_id === ctx.member.id;
            const canUpdate = canManage || (isAssignee && teamCan(ctx.role, "update_assigned_task"));
            const canReview = t.status === "in_review" && teamCan(ctx.role, "review") && (t.reviewer_member_id === ctx.member.id || canManage);
            const taskComments = comments.filter((c) => c.task_id === t.id);
            return (
              <li key={t.id}>
                <Card className="!p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] uppercase tracking-wide text-slate-400">{KIND_LABEL[t.kind]}</span>
                    <h3 className="text-sm font-bold text-white">{t.title}</h3>
                    <StatePill state={t.status === "done" ? "confirmed" : t.status === "in_review" ? "partial" : overdue ? "missing" : "potential"}>
                      {overdue ? `Overdue · ${STATUS_LABEL[t.status]}` : STATUS_LABEL[t.status]}
                    </StatePill>
                    {t.review_status === "changes_requested" && <StatePill state="missing">Changes requested</StatePill>}
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    Assigned: {t.assignee_member_id ? nameOf(ctx, t.assignee_member_id) : t.assignee_name ?? "Unassigned"}
                    {t.reviewer_member_id && ` · Reviewer: ${nameOf(ctx, t.reviewer_member_id)}`}
                    {t.due_at && ` · Due ${formatInZone(t.due_at, tz)}`}
                    {t.depends_on_task_id && ` · Depends on "${titleOf(t.depends_on_task_id)}"`}
                  </p>
                  {t.description && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-400">{t.description}</p>}
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    {canUpdate && (
                      <form action={updateTaskStatus} className="flex items-end gap-2">
                        <input type="hidden" name="pursuitId" value={p.id} />
                        <input type="hidden" name="taskId" value={t.id} />
                        <Field label="Status" htmlFor={`st-${t.id}`}>
                          <select id={`st-${t.id}`} name="status" defaultValue={t.status} className={inputClass}>
                            {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                        </Field>
                        <SubmitButton size="sm" variant="outline">Update</SubmitButton>
                      </form>
                    )}
                    {canReview && (
                      <form action={reviewTask} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="pursuitId" value={p.id} />
                        <input type="hidden" name="taskId" value={t.id} />
                        <Field label="Review note" htmlFor={`rv-${t.id}`}><input id={`rv-${t.id}`} name="comment" className={inputClass} /></Field>
                        <SubmitButton size="sm" name="decision" value="approve">Approve</SubmitButton>
                        <SubmitButton size="sm" variant="danger" name="decision" value="changes">Request changes</SubmitButton>
                      </form>
                    )}
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs text-[#22C8E5]">Comments ({taskComments.length})</summary>
                    <ul className="mt-2 flex flex-col gap-1 text-xs">
                      {taskComments.map((c) => (
                        <li key={c.id} className="text-slate-300"><span className="font-semibold text-white">{c.author_name}</span>: {c.body}</li>
                      ))}
                    </ul>
                    {teamCan(ctx.role, "comment") && (
                      <form action={addComment} className="mt-2 flex gap-2">
                        <input type="hidden" name="pursuitId" value={p.id} />
                        <input type="hidden" name="taskId" value={t.id} />
                        <label htmlFor={`c-${t.id}`} className="sr-only">Comment</label>
                        <input id={`c-${t.id}`} name="body" required className={inputClass} />
                        <SubmitButton size="sm">Post</SubmitButton>
                      </form>
                    )}
                  </details>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
