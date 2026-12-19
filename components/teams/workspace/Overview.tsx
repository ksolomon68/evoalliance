import Link from "next/link";
import { query } from "@/lib/db/mysql";
import { loadPursuitCoverage } from "@/lib/teams/data";
import { changePursuitStatus } from "@/app/actions/teams";
import { nextStatuses, PURSUIT_STATUS_LABELS, teamCan } from "@/lib/services/team-permissions";
import { Card } from "@/components/ui/Card";
import { Field, Money, SubmitButton, StatePill, inputClass } from "@/components/teams/ui";
import { formatInZone, daysUntil } from "@/lib/time";
import { activeMembers, nameOf, type WorkspaceCtx } from "./types";

export async function OverviewTab({ ctx }: { ctx: WorkspaceCtx }) {
  const p = ctx.pursuit;
  const cov = await loadPursuitCoverage(p.id, p.owner_member_id);
  const s = cov.summary;
  const [tasks, pendingClaims, openInvites] = await Promise.all([
    query<{ id: string; title: string; due_at: Date | null; status: string; assignee_member_id: string | null; kind: string }>(
      "SELECT id, title, due_at, status, assignee_member_id, kind FROM team_tasks WHERE pursuit_id = ? AND status <> 'done' ORDER BY due_at IS NULL, due_at LIMIT 8",
      [p.id]
    ),
    query<{ n: number }>("SELECT COUNT(*) AS n FROM team_requirement_coverage WHERE pursuit_id = ? AND status IN ('claimed','potential')", [p.id]),
    query<{ n: number }>("SELECT COUNT(*) AS n FROM team_invitations WHERE pursuit_id = ? AND status IN ('pending','viewed')", [p.id]),
  ]);
  const suggested = cov.requirements.filter((r) => r.suggestion_state === "suggested").length;
  const now = new Date();
  const overdue = tasks.filter((t) => t.due_at && new Date(t.due_at) < now);
  const canStatus = teamCan(ctx.role, "change_status");
  const nexts = nextStatuses(p.status, p.kind).filter((x) => x !== "awarded");

  // Next action, most important first.
  let next: { text: string; href: string };
  if (cov.requirements.length === 0) next = { text: "Add the requirements for this pursuit", href: `?tab=requirements` };
  else if (suggested > 0) next = { text: `Review ${suggested} suggested requirement(s)`, href: `?tab=requirements` };
  else if (Number(pendingClaims[0]?.n ?? 0) > 0 && teamCan(ctx.role, "confirm_coverage")) next = { text: `Review ${pendingClaims[0].n} coverage claim(s)`, href: `?tab=requirements` };
  else if (overdue.length > 0) next = { text: `${overdue.length} overdue task(s): ${overdue[0].title}`, href: `?tab=tasks` };
  else if (s.mandatoryGaps.length > 0) next = { text: `Find partners for ${s.mandatoryGaps[0].label}`, href: `?tab=partners&requirement=${s.mandatoryGaps[0].requirementId}` };
  else if (p.status === "draft" || p.status === "recruiting") next = { text: "All mandatory requirements are confirmed. Move to active pursuit.", href: `?tab=overview#status` };
  else next = { text: "Keep proposal sections moving", href: `?tab=tasks` };

  const d = daysUntil(p.deadline_at);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 lg:grid-cols-4">
        <Card className="lg:col-span-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Confirmed coverage</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#22C8E5]">{s.confirmedScore === null ? "Assessment pending" : `${s.confirmedScore}%`}</p>
          <p className="mt-1 text-[11px] text-slate-400">
            Possible with shortlisted and invited partners: {s.possibleScore === null ? "—" : `${s.possibleScore}%`} (not counted)
          </p>
          {s.optional.total > 0 && <p className="mt-1 text-[11px] text-slate-400">Optional items confirmed: {s.optional.confirmed} of {s.optional.total} (excluded from score)</p>}
        </Card>
        <Card>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Next deadline</p>
          <p className="mt-2 text-sm font-semibold text-white">{p.kind === "alliance" ? "No bid deadline (alliance)" : formatInZone(p.deadline_at, p.deadline_tz)}</p>
          {d !== null && <p className={`mt-1 text-xs ${d <= 7 ? "text-amber-300" : "text-slate-400"}`}>{d < 0 ? `${-d} day(s) past` : `${d} day(s) left`}</p>}
          {tasks[0]?.due_at && <p className="mt-1 text-xs text-slate-400">Next task due: {tasks[0].title} · {formatInZone(tasks[0].due_at, p.deadline_tz)}</p>}
        </Card>
        <Card>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Critical gaps</p>
          {s.mandatoryGaps.length === 0 ? (
            <p className="mt-2 text-sm text-emerald-300">{s.confirmedScore === null ? "No requirements yet" : "No mandatory gaps"}</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1 text-xs">
              {s.mandatoryGaps.slice(0, 5).map((g) => (
                <li key={g.requirementId}>
                  <Link href={`?tab=partners&requirement=${g.requirementId}`} className="text-rose-200 underline-offset-2 hover:underline">
                    {g.label}
                  </Link>{" "}
                  <StatePill state={g.state} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="border-[#22C8E5]/40">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Next action</p>
          <Link href={next.href} className="mt-2 block text-sm font-semibold text-white underline-offset-2 hover:text-[#22C8E5] hover:underline">
            {next.text} →
          </Link>
          <p className="mt-2 text-[11px] text-slate-400">{Number(openInvites[0]?.n ?? 0)} open invitation(s)</p>
        </Card>
      </div>

      <TeamMap ctx={ctx} cov={cov} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-display text-base font-bold text-white">Responsible people and open work</h2>
          {tasks.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400">No open tasks. {teamCan(ctx.role, "manage_tasks") && <Link className="text-[#22C8E5] underline" href="?tab=tasks">Add tasks and proposal sections</Link>}</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2 text-xs">
              {tasks.map((t) => (
                <li key={t.id} className="flex justify-between gap-2 border-b border-white/5 pb-1">
                  <span className="text-white">{t.title} <span className="text-slate-400">({t.kind.replace("_", " ")})</span></span>
                  <span className={t.due_at && new Date(t.due_at) < now ? "text-rose-300" : "text-slate-400"}>
                    {nameOf(ctx, t.assignee_member_id)} · {t.due_at ? formatInZone(t.due_at, p.deadline_tz) : "no due date"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card id="status">
          <h2 className="font-display text-base font-bold text-white">Pursuit status</h2>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <dt className="text-slate-400">Status</dt><dd className="text-white">{PURSUIT_STATUS_LABELS[p.status]}</dd>
            {p.kind !== "alliance" && (<><dt className="text-slate-400">Estimated value</dt><dd className="text-white"><Money amount={p.estimated_value} currency={p.currency} /> (pipeline estimate)</dd></>)}
            {p.submitted_at && (<><dt className="text-slate-400">Proposed amount</dt><dd className="text-white"><Money amount={p.proposed_amount} currency={p.proposed_currency} /></dd></>)}
          </dl>
          {canStatus && nexts.length > 0 ? (
            <form action={changePursuitStatus} className="mt-4 flex flex-col gap-3">
              <input type="hidden" name="pursuitId" value={p.id} />
              <Field label="Move to" htmlFor="status-to">
                <select id="status-to" name="status" className={inputClass}>
                  {nexts.map((n) => <option key={n} value={n}>{PURSUIT_STATUS_LABELS[n]}</option>)}
                </select>
              </Field>
              {nexts.includes("submitted") && (
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Proposed amount (if submitting)" htmlFor="proposedAmount">
                    <input id="proposedAmount" name="proposedAmount" inputMode="decimal" className={inputClass} />
                  </Field>
                  <Field label="Currency" htmlFor="proposedCurrency">
                    <input id="proposedCurrency" name="proposedCurrency" defaultValue={p.currency ?? "USD"} maxLength={3} className={inputClass} />
                  </Field>
                </div>
              )}
              <Field label="Note (optional)" htmlFor="status-note"><input id="status-note" name="note" className={inputClass} /></Field>
              <p className="text-[11px] text-slate-400">EVOALLIANCE never submits bids or signs agreements for you. Record here what your team did.</p>
              <div><SubmitButton size="sm">Change status</SubmitButton></div>
            </form>
          ) : (
            <p className="mt-3 text-xs text-slate-400">{canStatus ? "No further status changes are available." : "Only the owner or an administrator can change the status."}</p>
          )}
          {p.kind !== "alliance" && ["submitted", "under_review"].includes(p.status) && (
            <p className="mt-2 text-xs"><Link className="text-[#22C8E5] underline" href="?tab=outcome">Record the outcome</Link></p>
          )}
        </Card>
      </div>
    </div>
  );
}

function TeamMap({ ctx, cov }: { ctx: WorkspaceCtx; cov: Awaited<ReturnType<typeof loadPursuitCoverage>> }) {
  const reqs = cov.summary.requirements;
  const members = activeMembers(ctx);
  return (
    <Card>
      <h2 className="font-display text-base font-bold text-white">Team map</h2>
      <p className="mt-1 text-xs text-slate-400">Each requirement and who covers it. Select a gap to find partners for it.</p>
      {reqs.length === 0 ? (
        <p className="mt-3 text-xs text-slate-400">Add requirements to see the map.</p>
      ) : (
        <>
          {/* Visual map (decorative duplicate of the table below for sighted users) */}
          <div aria-hidden="true" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {reqs.map((r) => {
              const tone = r.state === "confirmed" ? "border-emerald-500/50" : r.state === "missing" ? "border-rose-500/60 border-dashed" : "border-amber-500/50";
              const body = (
                <div className={`h-full rounded-xl border-2 ${tone} bg-[#06213B]/60 p-3`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">{r.label}</span>
                    <StatePill state={r.state} />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">{r.importance} · weight {r.weight}</p>
                  <p className="mt-2 text-xs text-slate-200">
                    {r.confirmedBy.length ? r.confirmedBy.map((id) => nameOf(ctx, id)).join(", ") : r.partialBy.length ? `Partial: ${r.partialBy.map((id) => nameOf(ctx, id)).join(", ")}` : r.pendingReviewBy.length ? `Awaiting review: ${r.pendingReviewBy.map((id) => nameOf(ctx, id)).join(", ")}` : "Gap: find a partner →"}
                  </p>
                </div>
              );
              return r.state === "confirmed" ? (
                <div key={r.requirementId}>{body}</div>
              ) : (
                <Link key={r.requirementId} tabIndex={-1} href={`?tab=partners&requirement=${r.requirementId}`}>{body}</Link>
              );
            })}
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Team map as a table: requirement, importance, coverage state and covering businesses</caption>
              <thead className="text-slate-400">
                <tr>
                  <th scope="col" className="py-2 pr-3">Requirement</th>
                  <th scope="col" className="py-2 pr-3">Importance</th>
                  <th scope="col" className="py-2 pr-3">State</th>
                  <th scope="col" className="py-2 pr-3">Covered by</th>
                  <th scope="col" className="py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {reqs.map((r) => (
                  <tr key={r.requirementId} className="border-t border-white/10">
                    <th scope="row" className="py-2 pr-3 font-semibold text-white">{r.label}</th>
                    <td className="py-2 pr-3 text-slate-300">{r.importance}</td>
                    <td className="py-2 pr-3"><StatePill state={r.state} /></td>
                    <td className="py-2 pr-3 text-slate-300">{[...r.confirmedBy, ...r.partialBy].map((id) => nameOf(ctx, id)).join(", ") || "—"}</td>
                    <td className="py-2">
                      {r.state !== "confirmed" ? (
                        <Link href={`?tab=partners&requirement=${r.requirementId}`} className="text-[#22C8E5] underline">Find partners for {r.label}</Link>
                      ) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-slate-400">
            {members.length} active team member(s). Coverage is a planning aid and does not establish eligibility.
          </p>
        </>
      )}
    </Card>
  );
}
