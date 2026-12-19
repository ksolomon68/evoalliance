import { requireOrg } from "@/lib/auth/session";
import { canEditMembers } from "@/lib/auth/permissions";
import { query, queryOne } from "@/lib/db/mysql";
import { loadImpact } from "@/lib/impact/load";
import { formatMoney } from "@/lib/services/impact-report";
import { updateConcierge, enrollPilot, updatePilot, runAlertsNow } from "@/app/actions/growth-admin";
import { Card } from "@/components/ui/Card";
import { Field, Notice, SubmitButton, inputClass } from "@/components/teams/ui";
import { formatInZone } from "@/lib/time";

export default async function GrowthAdminPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const org = await requireOrg();
  const sp = await searchParams;
  if (!canEditMembers(org.role)) {
    return <p className="text-sm text-slate-300">This page is for Alliance staff.</p>;
  }

  const n = async (sql: string, params: unknown[] = [org.id]) => Number((await queryOne<{ n: number }>(sql, params))?.n ?? 0);
  const [
    businesses, withCaps, assessed, teams, activeTeams, invSent, invAccepted, appsOpen, needsOpen, openOpps, concierge, pilots, members, impact,
  ] = await Promise.all([
    n("SELECT COUNT(*) AS n FROM members WHERE org_id = ? AND status = 'active'"),
    n("SELECT COUNT(DISTINCT bc.member_id) AS n FROM business_capabilities bc INNER JOIN members m ON m.id = bc.member_id WHERE m.org_id = ?"),
    n("SELECT COUNT(DISTINCT ga.member_id) AS n FROM growth_assessments ga INNER JOIN members m ON m.id = ga.member_id WHERE m.org_id = ? AND ga.status = 'complete'"),
    n("SELECT COUNT(*) AS n FROM team_pursuits WHERE org_id = ?"),
    n("SELECT COUNT(*) AS n FROM team_pursuits WHERE org_id = ? AND status NOT IN ('awarded','not_awarded','withdrawn','completed','archived')"),
    n("SELECT COUNT(*) AS n FROM team_invitations i INNER JOIN team_pursuits p ON p.id = i.pursuit_id WHERE p.org_id = ? AND i.status <> 'draft'"),
    n("SELECT COUNT(*) AS n FROM team_invitations i INNER JOIN team_pursuits p ON p.id = i.pursuit_id WHERE p.org_id = ? AND i.status = 'accepted'"),
    n("SELECT COUNT(*) AS n FROM team_applications a INNER JOIN team_pursuits p ON p.id = a.pursuit_id WHERE p.org_id = ? AND a.status = 'pending'"),
    n("SELECT COUNT(*) AS n FROM partner_needs WHERE org_id = ? AND status = 'open'"),
    n(`SELECT COUNT(*) AS n FROM opportunities o LEFT JOIN opportunity_details d ON d.opportunity_id = o.id
       WHERE o.org_id = ? AND o.status = 'approved' AND d.closed_at IS NULL AND (o.expires_at IS NULL OR o.expires_at >= NOW())`),
    query<{
      id: string; kind: string; description: string; status: string; consent_to_share: number; follow_up_at: Date | null; resolution: string | null;
      is_pilot: number; created_at: Date; business_name: string; pursuit_title: string | null; assignee: string | null;
    }>(
      `SELECT c.id, c.kind, c.description, c.status, c.consent_to_share, c.follow_up_at, c.resolution, c.is_pilot, c.created_at,
              m.business_name, p.title AS pursuit_title, u.email AS assignee
       FROM concierge_requests c INNER JOIN members m ON m.id = c.member_id
       LEFT JOIN team_pursuits p ON p.id = c.pursuit_id
       LEFT JOIN users u ON u.id = c.assigned_user_id
       WHERE c.org_id = ? ORDER BY c.status IN ('resolved','closed'), c.created_at LIMIT 100`,
      [org.id]
    ),
    query<{ member_id: string; business_name: string; consent_recorded_at: Date; baseline_goals: string | null; last_review_at: Date | null; feedback: string | null }>(
      `SELECT pe.member_id, m.business_name, pe.consent_recorded_at, pe.baseline_goals, pe.last_review_at, pe.feedback
       FROM pilot_enrollments pe INNER JOIN members m ON m.id = pe.member_id WHERE pe.org_id = ? ORDER BY m.business_name`,
      [org.id]
    ),
    query<{ id: string; business_name: string }>(
      `SELECT m.id, m.business_name FROM members m WHERE m.org_id = ? AND m.status = 'active'
         AND NOT EXISTS (SELECT 1 FROM pilot_enrollments pe WHERE pe.member_id = m.id) ORDER BY m.business_name`,
      [org.id]
    ),
    loadImpact({ orgId: org.id, memberId: null, from: null, to: null }),
  ]);
  const r = impact.report;
  const [alertRuns, alertOptIns] = await Promise.all([
    query<{ id: string; trigger_kind: string; started_at: Date; alerts_created: number; emails_sent: number; error: string | null }>(
      "SELECT id, trigger_kind, started_at, alerts_created, emails_sent, error FROM alert_runs WHERE org_id = ? OR org_id IS NULL ORDER BY started_at DESC LIMIT 5",
      [org.id]
    ).catch(() => []),
    queryOne<{ searches: number; needs: number }>(
      `SELECT (SELECT COUNT(*) FROM saved_searches WHERE org_id = ? AND alerts_opt_in = 1) AS searches,
              (SELECT COUNT(*) FROM partner_needs WHERE org_id = ? AND alerts_opt_in = 1 AND status = 'open') AS needs`,
      [org.id, org.id]
    ),
  ]);
  const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "—");

  const metrics: [string, string | number][] = [
    ["Active businesses", businesses],
    ["Businesses with capabilities listed", `${withCaps} (${pct(withCaps, businesses)})`],
    ["Completed growth assessments", `${assessed} (${pct(assessed, businesses)})`],
    ["Teams created / active", `${teams} / ${activeTeams}`],
    ["Invitations sent / accepted", `${invSent} / ${invAccepted} (${pct(invAccepted, invSent)})`],
    ["Pending join requests", appsOpen],
    ["Open partner needs", needsOpen],
    ["Open opportunities", openOpps],
    ["Proposals submitted", r.counts.proposalsSubmitted],
    ["Awards recorded", r.counts.confirmedAwards],
  ];

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Growth, teams and impact</h1>
        <p className="mt-1 text-sm text-slate-300">Alliance-wide adoption and outcomes, the concierge queue and the optional pilot.</p>
      </div>
      <Notice notice={sp.notice} error={sp.error} />

      <Card>
        <h2 className="font-display text-lg font-bold text-white">Adoption</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
          {metrics.map(([k, v]) => (
            <div key={k} className="rounded-lg border border-white/10 p-3"><dt className="text-xs text-slate-400">{k}</dt><dd className="mt-1 font-semibold text-white">{v}</dd></div>
          ))}
        </dl>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-white">Outcomes</h2>
          <div className="flex gap-2 text-xs">
            <a className="rounded-lg border border-white/25 px-3 py-1.5 font-semibold text-white" href="/api/impact/export?format=csv&scope=org">CSV</a>
            <a className="rounded-lg border border-white/25 px-3 py-1.5 font-semibold text-white" href="/api/impact/export?format=pdf&scope=org">PDF</a>
          </div>
        </div>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-5">
          {[
            ["Pipeline estimate", formatMoney(r.pipelineEstimate)],
            ["Proposed", formatMoney(r.proposed)],
            ["Awarded (each award once)", formatMoney(r.awarded)],
            ["Assigned member shares", formatMoney(r.memberShares)],
            ["Payments received", formatMoney(r.receipts)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-white/10 p-3"><dt className="text-xs text-slate-400">{k}</dt><dd className="mt-1 font-semibold text-white" data-metric={k}>{v}</dd></div>
          ))}
        </dl>
        <p className="mt-2 text-[11px] text-slate-400">
          Awards: {r.evidence.awards.verified} verified, {r.evidence.awards.documented} documented, {r.evidence.awards.self_reported} self-reported.
          Totals are not added across categories.
        </p>
      </Card>

      <Card id="alerts">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-white">Alerts</h2>
          <form action={runAlertsNow}><SubmitButton size="sm">Run alerts now</SubmitButton></form>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          {Number(alertOptIns?.searches ?? 0)} saved search(es) and {Number(alertOptIns?.needs ?? 0)} partner need(s) have alerts on.
          A scheduled job should call <code className="text-slate-200">POST /api/cron/alerts</code> with the CRON_SECRET (see the admin guide).
          Each business gets at most one digest per run, following its email preference.
        </p>
        {alertRuns.length > 0 && (
          <ul className="mt-3 text-xs text-slate-300">
            {alertRuns.map((a) => (
              <li key={a.id}>
                {formatInZone(a.started_at, "America/Chicago")} · {a.trigger_kind} · {a.alerts_created} alert(s), {a.emails_sent} email(s)
                {a.error ? <span className="text-red-300"> · failed: {a.error}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card id="concierge">
        <h2 className="font-display text-lg font-bold text-white">Concierge queue</h2>
        <p className="mt-1 text-xs text-slate-400">Members ask for help finding partners or shaping a pursuit. Contact a member only within what they consented to share.</p>
        {concierge.length === 0 ? <p className="mt-3 text-xs text-slate-400">No requests yet.</p> : (
          <ul className="mt-3 divide-y divide-white/10">
            {concierge.map((c) => (
              <li key={c.id} className="py-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-white">{c.business_name}</span>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-slate-200">{c.kind.replace("_", " ")}</span>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-slate-200">{c.status.replace("_", " ")}</span>
                  {c.is_pilot ? <span className="rounded bg-[#22C8E5]/20 px-2 py-0.5 text-[#22C8E5]">pilot</span> : null}
                  <span className="text-slate-400">{formatInZone(c.created_at, "America/Chicago")}</span>
                </div>
                <p className="mt-1 text-slate-200">{c.description}</p>
                <p className="mt-1 text-slate-400">
                  {c.pursuit_title ? `Team: ${c.pursuit_title} · ` : ""}
                  {c.consent_to_share ? "May share profile with suggested partners" : "Do not share details with other members"}
                  {c.assignee ? ` · Assigned to ${c.assignee}` : " · Unassigned"}
                  {c.follow_up_at ? ` · Follow up ${new Date(c.follow_up_at).toISOString().slice(0, 10)}` : ""}
                </p>
                {c.resolution && <p className="mt-1 text-emerald-300">Resolution: {c.resolution}</p>}
                <details className="mt-2">
                  <summary className="cursor-pointer font-semibold text-[#22C8E5]">Update</summary>
                  <form action={updateConcierge} className="mt-2 grid gap-2 sm:grid-cols-4">
                    <input type="hidden" name="requestId" value={c.id} />
                    <Field label="Status" htmlFor={`cs-${c.id}`}>
                      <select id={`cs-${c.id}`} name="status" defaultValue={c.status} className={inputClass}>
                        <option value="open">Open</option><option value="assigned">Assigned</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option><option value="closed">Closed</option>
                      </select>
                    </Field>
                    <Field label="Follow up on" htmlFor={`cf-${c.id}`}><input id={`cf-${c.id}`} type="date" name="followUp" defaultValue={c.follow_up_at ? new Date(c.follow_up_at).toISOString().slice(0, 10) : ""} className={inputClass} /></Field>
                    <Field label="Resolution or notes" htmlFor={`cr-${c.id}`} className="sm:col-span-2"><input id={`cr-${c.id}`} name="resolution" className={inputClass} /></Field>
                    <label className="flex items-center gap-2 text-slate-200"><input type="checkbox" name="assignMe" className="h-4 w-4 accent-[#22C8E5]" /> Assign to me</label>
                    <div><SubmitButton size="sm">Save</SubmitButton></div>
                  </form>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card id="pilot">
        <h2 className="font-display text-lg font-bold text-white">Pilot ({pilots.length} of 50)</h2>
        <p className="mt-1 text-xs text-slate-400">Optional. Enrol a business only after it has agreed to take part. Enrolled businesses&apos; concierge requests are tagged for follow-up.</p>
        {pilots.length > 0 && (
          <ul className="mt-3 divide-y divide-white/10 text-xs">
            {pilots.map((p) => (
              <li key={p.member_id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <div className="font-semibold text-white">{p.business_name}</div>
                  <div className="text-slate-400">Consent {formatInZone(p.consent_recorded_at, "America/Chicago")}{p.last_review_at ? ` · Last review ${new Date(p.last_review_at).toISOString().slice(0, 10)}` : ""}</div>
                  {p.baseline_goals && <div className="text-slate-300">Goals: {p.baseline_goals}</div>}
                  {p.feedback && <div className="text-slate-300">Feedback: {p.feedback}</div>}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <form action={updatePilot} className="flex items-end gap-2">
                    <input type="hidden" name="memberId" value={p.member_id} />
                    <Field label="Review feedback" htmlFor={`pf-${p.member_id}`}><input id={`pf-${p.member_id}`} name="feedback" className={inputClass} /></Field>
                    <SubmitButton size="sm">Record review</SubmitButton>
                  </form>
                  <form action={updatePilot}><input type="hidden" name="memberId" value={p.member_id} /><input type="hidden" name="op" value="remove" /><SubmitButton size="sm" variant="outline">Remove</SubmitButton></form>
                </div>
              </li>
            ))}
          </ul>
        )}
        {pilots.length < 50 && members.length > 0 && (
          <form action={enrollPilot} className="mt-4 grid gap-2 sm:grid-cols-4">
            <Field label="Business" htmlFor="pe-m">
              <select id="pe-m" name="memberId" className={inputClass}>{members.map((m) => <option key={m.id} value={m.id}>{m.business_name}</option>)}</select>
            </Field>
            <Field label="Baseline goals" htmlFor="pe-g" className="sm:col-span-2"><input id="pe-g" name="baselineGoals" className={inputClass} /></Field>
            <label className="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" name="consent" className="h-4 w-4 accent-[#22C8E5]" /> The business agreed to join</label>
            <div><SubmitButton size="sm">Enrol</SubmitButton></div>
          </form>
        )}
      </Card>
    </div>
  );
}
