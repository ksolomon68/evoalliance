import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { query, queryOne } from "@/lib/db/mysql";
import { loadTaxonomy } from "@/lib/teams/data";
import {
  ASSESSMENT_STEPS,
  GOAL_OPTIONS,
  OBSTACLE_OPTIONS,
  type AssessmentAnswers,
  type AssessmentResult,
} from "@/lib/services/growth-assessment";
import {
  saveAssessmentStep,
  completeAssessment,
  restartAssessment,
  updatePlanTask,
  addPlanTask,
  savePartnerNeed,
  closePartnerNeed,
  requestConcierge,
} from "@/app/actions/growth";
import { formatDate } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { AlertsPanel } from "@/components/alerts/AlertsPanel";
import { Field, Notice, SubmitButton, inputClass, StatePill } from "@/components/teams/ui";

const parse = <T,>(raw: unknown, fallback: T): T => {
  if (!raw) return fallback;
  try {
    return (typeof raw === "string" ? JSON.parse(raw) : raw) as T;
  } catch {
    return fallback;
  }
};

export default async function GrowthPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; notice?: string; error?: string; assist?: string }>;
}) {
  const sp = await searchParams;
  const member = await requireMember();
  const [current, latestDone, tasks, needs, requests, taxonomy, myTeams] = await Promise.all([
    queryOne<{ answers_json: unknown }>("SELECT answers_json FROM growth_assessments WHERE member_id = ? AND status = 'in_progress' ORDER BY started_at DESC LIMIT 1", [member.id]),
    queryOne<{ result_json: unknown; completed_at: Date }>("SELECT result_json, completed_at FROM growth_assessments WHERE member_id = ? AND status = 'complete' ORDER BY completed_at DESC LIMIT 1", [member.id]),
    query<{ id: string; week: number; title: string; detail: string | null; owner_name: string | null; due_date: Date | null; status: string; link_href: string | null }>(
      "SELECT id, week, title, detail, owner_name, due_date, status, link_href FROM growth_plan_tasks WHERE member_id = ? ORDER BY week, due_date, created_at",
      [member.id]
    ),
    query<{ id: string; capability_id: string | null; description: string | null; alerts_opt_in: number; status: string; created_at: Date }>(
      "SELECT id, capability_id, description, alerts_opt_in, status, created_at FROM partner_needs WHERE member_id = ? ORDER BY status = 'open' DESC, created_at DESC",
      [member.id]
    ),
    query<{ id: string; kind: string; status: string; created_at: Date; resolution: string | null }>(
      "SELECT id, kind, status, created_at, resolution FROM concierge_requests WHERE member_id = ? ORDER BY created_at DESC LIMIT 10",
      [member.id]
    ),
    loadTaxonomy(),
    query<{ id: string; title: string }>(
      "SELECT p.id, p.title FROM team_pursuits p INNER JOIN team_members tm ON tm.pursuit_id = p.id AND tm.member_id = ? AND tm.status = 'active' ORDER BY p.updated_at DESC LIMIT 20",
      [member.id]
    ),
  ]);
  const answers = parse<AssessmentAnswers>(current?.answers_json, {});
  const result = parse<AssessmentResult | null>(latestDone?.result_json, null);
  const inAssessment = !!sp.step || (!result && !!current) || (!result && !current);
  const stepKey = sp.step && (ASSESSMENT_STEPS.some((s) => s.key === sp.step) || sp.step === "review") ? sp.step : "services";
  const stepIdx = ASSESSMENT_STEPS.findIndex((s) => s.key === stepKey);
  const labelOf = (id: string | null) => taxonomy.find((t) => t.id === id)?.label ?? "Any";

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Growth Plan</h1>
        <p className="mt-1 text-sm text-slate-300">A short assessment (under five minutes, saved after every step) that turns your profile into a practical 30-day plan.</p>
      </div>
      <Notice notice={sp.notice} error={sp.error} />

      {inAssessment && (
        <Card>
          <nav aria-label="Assessment progress" className="mb-4">
            <ol className="flex flex-wrap gap-2 text-[11px]">
              {ASSESSMENT_STEPS.map((s, i) => (
                <li key={s.key}>
                  <Link href={`/portal/growth?step=${s.key}`} aria-current={s.key === stepKey ? "step" : undefined}
                    className={`rounded-full border px-2 py-0.5 ${s.key === stepKey ? "border-[#22C8E5] text-white" : "border-white/15 text-slate-400"}`}>
                    {i + 1}. {s.label}{s.optional ? " (optional)" : ""}
                  </Link>
                </li>
              ))}
              <li><Link href="/portal/growth?step=review" className={`rounded-full border px-2 py-0.5 ${stepKey === "review" ? "border-[#22C8E5] text-white" : "border-white/15 text-slate-400"}`}>Finish</Link></li>
            </ol>
          </nav>

          {stepKey === "review" ? (
            <div className="flex flex-col gap-3">
              <h2 className="font-display text-lg font-bold text-white">Ready for your plan</h2>
              <p className="text-sm text-slate-300">We combine your answers with your profile and evidence. Nothing is sent to a paid AI service.</p>
              <form action={completeAssessment}><SubmitButton pendingLabel="Building your plan…">See my 30-day plan</SubmitButton></form>
            </div>
          ) : (
            <form action={saveAssessmentStep} className="flex flex-col gap-3">
              <input type="hidden" name="step" value={stepKey} />
              <h2 className="font-display text-lg font-bold text-white">Step {stepIdx + 1} of {ASSESSMENT_STEPS.length}: {ASSESSMENT_STEPS[stepIdx]?.label}</h2>
              {stepKey === "services" && (
                <Field label="Your main products or services (comma separated)" htmlFor="a-services"><textarea id="a-services" name="services" rows={2} required defaultValue={answers.services ?? ""} className={inputClass} /></Field>
              )}
              {stepKey === "customers" && (
                <Field label="Who you sell to today (comma separated)" htmlFor="a-customers"><textarea id="a-customers" name="customers" rows={2} required defaultValue={answers.customers ?? ""} className={inputClass} /></Field>
              )}
              {stepKey === "goals" && (
                <fieldset className="grid gap-1 sm:grid-cols-2">
                  <legend className="mb-1 text-xs font-semibold text-slate-200">Choose your goals</legend>
                  {Object.entries(GOAL_OPTIONS).map(([k, v]) => (
                    <label key={k} className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" name="goals" value={k} defaultChecked={answers.goals?.includes(k)} className="h-4 w-4 accent-[#22C8E5]" /> {v}</label>
                  ))}
                </fieldset>
              )}
              {stepKey === "obstacles" && (
                <fieldset className="grid gap-1 sm:grid-cols-2">
                  <legend className="mb-1 text-xs font-semibold text-slate-200">What is in the way? (optional)</legend>
                  {Object.entries(OBSTACLE_OPTIONS).map(([k, v]) => (
                    <label key={k} className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" name="obstacles" value={k} defaultChecked={answers.obstacles?.includes(k)} className="h-4 w-4 accent-[#22C8E5]" /> {v}</label>
                  ))}
                </fieldset>
              )}
              {stepKey === "projects" && (
                <>
                  <Field label="Projects you want to win (optional)" htmlFor="a-proj"><textarea id="a-proj" name="desiredProjects" rows={2} defaultValue={answers.desiredProjects ?? ""} className={inputClass} /></Field>
                  <Field label="Capabilities you would need from partners (comma separated, optional)" htmlFor="a-miss"><input id="a-miss" name="missingCapabilities" defaultValue={answers.missingCapabilities ?? ""} className={inputClass} /></Field>
                </>
              )}
              {stepKey === "collaboration" && (
                <Field label="How do you want to collaborate?" htmlFor="a-collab">
                  <select id="a-collab" name="collaboration" defaultValue={answers.collaboration ?? "unsure"} className={inputClass}>
                    <option value="lead">Lead teams</option><option value="join">Join teams led by others</option><option value="both">Both</option><option value="alliance">Ongoing alliances</option><option value="unsure">Not sure yet</option>
                  </select>
                </Field>
              )}
              {stepKey === "interests" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Interested in government contracting?" htmlFor="a-gov">
                    <select id="a-gov" name="govconInterest" defaultValue={answers.govconInterest ?? "skip"} className={inputClass}><option value="skip">Skip</option><option value="yes">Yes</option><option value="no">No</option></select>
                  </Field>
                  <Field label="Interested in AI training for your business?" htmlFor="a-ai">
                    <select id="a-ai" name="aiInterest" defaultValue={answers.aiInterest ?? "skip"} className={inputClass}><option value="skip">Skip</option><option value="yes">Yes</option><option value="no">No</option></select>
                  </Field>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <SubmitButton>Save and continue</SubmitButton>
                {stepIdx > 0 && <Link href={`/portal/growth?step=${ASSESSMENT_STEPS[stepIdx - 1].key}`} className="rounded-lg border border-white/25 px-4 py-2 text-sm font-semibold text-white">Back</Link>}
              </div>
              <p className="text-[11px] text-slate-400">Your answers are saved after every step; you can leave and come back.</p>
            </form>
          )}
        </Card>
      )}

      {result && !sp.step && (
        <>
          <Card className="border-[#22C8E5]/40">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Do this first</p>
            <h2 className="mt-1 font-display text-xl font-bold text-white">{result.immediateAction.title}</h2>
            <p className="mt-1 text-sm text-slate-300">{result.immediateAction.why}</p>
            <Link href={result.immediateAction.href} className="mt-3 inline-block rounded-lg bg-[#22C8E5] px-4 py-2 text-sm font-bold text-[#031120]">Start</Link>
            <p className="mt-3 text-[11px] text-slate-400">Assessment completed {formatDate(latestDone?.completed_at)}.</p>
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <h2 className="font-display text-base font-bold text-white">Strengths</h2>
              <ul className="mt-2 list-disc pl-5 text-sm text-slate-200">{result.strengths.map((s) => <li key={s}>{s}</li>)}</ul>
            </Card>
            <Card>
              <h2 className="font-display text-base font-bold text-white">Evidence gaps</h2>
              {result.evidenceGaps.length ? <ul className="mt-2 list-disc pl-5 text-sm text-amber-200">{result.evidenceGaps.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="mt-2 text-sm text-slate-300">None found.</p>}
            </Card>
            <Card>
              <h2 className="font-display text-base font-bold text-white">Partner types to look for</h2>
              <ul className="mt-2 list-disc pl-5 text-sm text-slate-200">{result.recommendedPartnerTypes.map((s) => <li key={s}>{s}</li>)}</ul>
            </Card>
            <Card>
              <h2 className="font-display text-base font-bold text-white">Opportunities</h2>
              <p className="mt-2 text-sm text-slate-200">{result.opportunitiesSummary}</p>
              <p className="mt-2 text-xs"><a className="text-[#22C8E5] underline" href="https://evogovcon.com/" target="_blank" rel="noopener noreferrer">Government contracting intelligence on EVOGOVCON ↗</a></p>
            </Card>
          </div>
          <Card>
            <h2 className="font-display text-base font-bold text-white">Readiness</h2>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {result.readiness.map((r) => (
                <li key={r.key} className="text-xs">
                  <div className="flex justify-between text-slate-200"><span>{r.label}</span><span>{r.value}%</span></div>
                  <div className="mt-1 h-1.5 rounded bg-white/10" role="presentation"><div className="h-1.5 rounded bg-[#22C8E5]" style={{ width: `${r.value}%` }} /></div>
                  <p className="mt-1 text-[11px] text-slate-400">{r.explanation}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-300">
              {result.trainingLink ? "Recommended for you based on your answers: " : "Optional training: "}
              <a className="text-[#22C8E5] underline" href="https://evobrandai.com/" target="_blank" rel="noopener noreferrer">EVOBRAND AI courses ↗</a>
              {result.trainingLink ? "" : " (not required for anything in your plan)."}
            </p>
          </Card>
          <form action={restartAssessment}><SubmitButton variant="outline" size="sm">Retake the assessment</SubmitButton></form>
        </>
      )}

      <Card id="plan">
        <h2 className="font-display text-lg font-bold text-white">Your 30-day plan</h2>
        {tasks.length === 0 ? (
          <p className="mt-2 text-sm text-slate-400">Finish the assessment to get a plan, or add your own tasks below.</p>
        ) : (
          [1, 2, 3, 4].map((w) => {
            const wk = tasks.filter((t) => t.week === w);
            if (!wk.length) return null;
            return (
              <div key={w} className="mt-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Week {w}</h3>
                <ul className="mt-1 flex flex-col gap-2">
                  {wk.map((t) => (
                    <li key={t.id} className="rounded-lg border border-white/10 p-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-sm font-semibold ${t.status === "done" ? "text-slate-400 line-through" : "text-white"}`}>{t.title}</span>
                        <StatePill state={t.status === "done" ? "confirmed" : t.status === "in_progress" ? "partial" : t.status === "skipped" ? "unknown" : "potential"}>{t.status.replace("_", " ")}</StatePill>
                        {t.link_href && <Link href={t.link_href} className="text-[#22C8E5] underline">Open</Link>}
                      </div>
                      {t.detail && <p className="mt-1 text-slate-300">{t.detail}</p>}
                      <form action={updatePlanTask} className="mt-2 flex flex-wrap items-end gap-2">
                        <input type="hidden" name="taskId" value={t.id} />
                        <Field label="Status" htmlFor={`pt-s-${t.id}`}>
                          <select id={`pt-s-${t.id}`} name="status" defaultValue={t.status} className={inputClass}>
                            <option value="todo">To do</option><option value="in_progress">In progress</option><option value="done">Done</option><option value="skipped">Skip</option>
                          </select>
                        </Field>
                        <Field label="Owner" htmlFor={`pt-o-${t.id}`}><input id={`pt-o-${t.id}`} name="ownerName" defaultValue={t.owner_name ?? ""} className={inputClass} /></Field>
                        <Field label="Due" htmlFor={`pt-d-${t.id}`}><input id={`pt-d-${t.id}`} name="dueDate" type="date" defaultValue={t.due_date ? new Date(t.due_date).toISOString().slice(0, 10) : ""} className={inputClass} /></Field>
                        <SubmitButton size="sm" variant="outline">Save</SubmitButton>
                      </form>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
        <details className="mt-4 rounded-lg border border-white/10 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-white">Add a task</summary>
          <form action={addPlanTask} className="mt-2 grid gap-2 sm:grid-cols-4">
            <Field label="Task" htmlFor="np-title" className="sm:col-span-2"><input id="np-title" name="title" required minLength={3} className={inputClass} /></Field>
            <Field label="Week" htmlFor="np-week"><select id="np-week" name="week" className={inputClass}><option>1</option><option>2</option><option>3</option><option>4</option></select></Field>
            <Field label="Due" htmlFor="np-due"><input id="np-due" name="dueDate" type="date" className={inputClass} /></Field>
            <div><SubmitButton size="sm">Add</SubmitButton></div>
          </form>
        </details>
      </Card>

      <AlertsPanel memberId={member.id} returnTo="/portal/growth#alerts" showPreference={false} />

      <Card id="need">
        <h2 className="font-display text-lg font-bold text-white">Partner needs</h2>
        <p className="mt-1 text-xs text-slate-400">When the network has no suitable partner yet, save the need. With alerts on, you are told when a matching business joins.</p>
        {needs.length > 0 && (
          <ul className="mt-3 flex flex-col gap-2 text-xs">
            {needs.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 p-2">
                <span className="font-semibold text-white">{labelOf(n.capability_id)}</span>
                {n.description && <span className="text-slate-300">{n.description}</span>}
                <StatePill state={n.status === "open" ? "potential" : "confirmed"}>{n.status}</StatePill>
                {n.alerts_opt_in ? <span className="text-slate-400">alerts on</span> : null}
                {n.status === "open" && (
                  <form action={closePartnerNeed} className="ml-auto flex gap-1">
                    <input type="hidden" name="needId" value={n.id} />
                    <SubmitButton size="sm" variant="outline" name="status" value="fulfilled">Found one</SubmitButton>
                    <SubmitButton size="sm" variant="outline" name="status" value="closed">Close</SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        <form action={savePartnerNeed} className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Capability needed" htmlFor="pn-cap">
            <select id="pn-cap" name="capabilityId" className={inputClass}>
              <option value="">Not in the list</option>
              {taxonomy.filter((t) => !t.isCustom).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </Field>
          <Field label="Partner type" htmlFor="pn-type"><input id="pn-type" name="partnerType" maxLength={80} placeholder="e.g. Subcontractor" className={inputClass} /></Field>
          <Field label="Describe the need" htmlFor="pn-desc" className="sm:col-span-2"><textarea id="pn-desc" name="description" rows={2} className={inputClass} /></Field>
          <label className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" name="alerts" defaultChecked className="h-4 w-4 accent-[#22C8E5]" /> Alert me when a matching business joins</label>
          <Field label="Who can see this need" htmlFor="pn-vis">
            <select id="pn-vis" name="visibility" className={inputClass}><option value="private">Only my business</option><option value="members">Members (so they can reach out)</option></select>
          </Field>
          <div><SubmitButton>Save partner need</SubmitButton></div>
        </form>
      </Card>

      <Card id="assist">
        <h2 className="font-display text-lg font-bold text-white">Ask the EVOALLIANCE team for help</h2>
        <p className="mt-1 text-xs text-slate-400">A person on the chapter team reviews each request. Nothing is shared with other businesses without your consent.</p>
        {requests.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1 text-xs text-slate-300">
            {requests.map((r) => <li key={r.id}>{formatDate(r.created_at)} · {r.kind.replace("_", " ")} · <StatePill state={r.status === "resolved" ? "confirmed" : "potential"}>{r.status}</StatePill>{r.resolution ? ` · ${r.resolution}` : ""}</li>)}
          </ul>
        )}
        <form action={requestConcierge} className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="What do you need?" htmlFor="cq-kind">
            <select id="cq-kind" name="kind" defaultValue={sp.assist ? "partner_search" : "partner_search"} className={inputClass}>
              <option value="partner_search">Help finding a partner</option><option value="introduction">An introduction</option><option value="pursuit_help">Help with a pursuit</option><option value="profile_help">Help with my profile</option><option value="other">Something else</option>
            </select>
          </Field>
          <Field label="Related team (optional)" htmlFor="cq-team">
            <select id="cq-team" name="pursuitId" defaultValue={sp.assist ?? ""} className={inputClass}>
              <option value="">None</option>
              {myTeams.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </Field>
          <Field label="Details" htmlFor="cq-desc" className="sm:col-span-2"><textarea id="cq-desc" name="description" rows={3} required minLength={10} className={inputClass} /></Field>
          <label className="flex items-center gap-2 text-sm text-slate-200 sm:col-span-2"><input type="checkbox" name="consent" className="h-4 w-4 accent-[#22C8E5]" /> The team may share my need with businesses they think can help</label>
          <div><SubmitButton>Send request</SubmitButton></div>
        </form>
      </Card>
    </div>
  );
}
