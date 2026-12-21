import { ButtonLink } from "@/components/ui/Button";
import Link from "next/link";
import type { CurrentMember } from "@/lib/auth/session";
import { query, safeQuery } from "@/lib/db/mysql";
import { rankActions, type CandidateAction, type ActionState } from "@/lib/services/next-action";
import { loadPursuitCoverage } from "@/lib/teams/data";
import { matchingOpportunities } from "@/lib/growth/facts";
import { setActionState } from "@/app/actions/dashboard";
import { PURSUIT_STATUS_LABELS, type PursuitStatus } from "@/lib/services/team-permissions";
import { formatInZone } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { SubmitButton } from "@/components/teams/ui";

const actionLabels: Record<CandidateAction["kind"], string> = {
  deadline: "Review deadline",
  overdue_task: "Review task",
  invitation: "View invitation",
  application: "Review requests",
  mandatory_gap: "Find a partner",
  alert: "View alerts",
  opportunity: "Review opportunity",
  partner_match: "View match",
  growth_task: "Open task",
  setup: "Get started",
};

const OPEN = "('draft','recruiting','qualification_review','active_pursuit','proposal_development','submitted','under_review')";

/**
 * One recommended next action, chosen deterministically from the member's
 * real data, with dismiss / snooze / done. Also lists active teams so Build
 * a Team stays one tap away on mobile.
 */
export async function RecommendedAction({ member }: { member: CurrentMember }) {
  const now = new Date();
  const [invites, myTeams, overdue, apps, plan, caps, assessment, states] = await Promise.all([
    query<{ id: string; title: string; expires_at: Date | null }>(
      `SELECT i.id, p.title, i.expires_at FROM team_invitations i INNER JOIN team_pursuits p ON p.id = i.pursuit_id
       WHERE i.invited_member_id = ? AND i.status IN ('pending','viewed') AND (i.expires_at IS NULL OR i.expires_at > NOW())`,
      [member.id]
    ),
    query<{ id: string; title: string; status: PursuitStatus; deadline_at: Date | null; deadline_tz: string | null; owner_member_id: string; role: string }>(
      `SELECT p.id, p.title, p.status, p.deadline_at, p.deadline_tz, p.owner_member_id, tm.role
       FROM team_pursuits p INNER JOIN team_members tm ON tm.pursuit_id = p.id AND tm.member_id = ? AND tm.status = 'active'
       WHERE p.status IN ${OPEN} ORDER BY p.deadline_at IS NULL, p.deadline_at`,
      [member.id]
    ),
    query<{ id: string; title: string; pursuit_id: string; due_at: Date }>(
      `SELECT t.id, t.title, t.pursuit_id, t.due_at FROM team_tasks t
       INNER JOIN team_members tm ON tm.pursuit_id = t.pursuit_id AND tm.member_id = t.assignee_member_id AND tm.status = 'active'
       WHERE t.assignee_member_id = ? AND t.status <> 'done' AND t.due_at < NOW()`,
      [member.id]
    ),
    query<{ pursuit_id: string; n: number; title: string }>(
      `SELECT a.pursuit_id, COUNT(*) AS n, p.title FROM team_applications a INNER JOIN team_pursuits p ON p.id = a.pursuit_id
       WHERE a.status = 'pending' AND p.owner_member_id = ? GROUP BY a.pursuit_id, p.title`,
      [member.id]
    ),
    query<{ id: string; title: string; due_date: Date | null; link_href: string | null }>(
      "SELECT id, title, due_date, link_href FROM growth_plan_tasks WHERE member_id = ? AND status IN ('todo','in_progress') ORDER BY week, due_date LIMIT 3",
      [member.id]
    ),
    query<{ capability_id: string }>("SELECT capability_id FROM business_capabilities WHERE member_id = ?", [member.id]),
    safeQuery<{ n: number }>("SELECT COUNT(*) AS n FROM growth_assessments WHERE member_id = ? AND status = 'complete'", [member.id]),
    query<{ action_key: string; state: ActionState["state"]; snoozed_until: Date | null }>(
      "SELECT action_key, state, snoozed_until FROM dashboard_action_state WHERE member_id = ?",
      [member.id]
    ),
  ]);

  const actions: CandidateAction[] = [];
  const alertRows = await safeQuery<{ source_kind: string; n: number; latest: string }>(
    `SELECT source_kind, COUNT(*) AS n, CONCAT(UNIX_TIMESTAMP(MAX(created_at)), '-', COUNT(*)) AS latest FROM member_alerts
     WHERE member_id = ? AND is_baseline = 0 AND read_at IS NULL GROUP BY source_kind`,
    [member.id]
  );
  for (const a of alertRows.rows) {
    const n = Number(a.n);
    if (a.source_kind === "saved_search") {
      actions.push({ key: `alert:search-${a.latest}`, kind: "alert", title: `${n} new listing(s) match your saved searches`, rationale: "From the alerts you turned on.", href: "/portal/opportunities#alerts" });
    } else {
      actions.push({ key: `alert:need-${a.latest}`, kind: "alert", title: `${n} business(es) now match your partner need`, rationale: "From the alerts you turned on.", href: "/portal/growth#alerts" });
    }
  }
  for (const i of invites) {
    actions.push({ key: `invitation:${i.id}`, kind: "invitation", title: `Respond to the team invitation for “${i.title}”`, rationale: "A team lead is waiting for your answer.", href: `/portal/teams/invitations/${i.id}`, dueAt: i.expires_at });
  }
  for (const t of myTeams) {
    if (t.deadline_at && new Date(t.deadline_at).getTime() > now.getTime()) {
      actions.push({ key: `deadline:${t.id}`, kind: "deadline", title: `Submission deadline for “${t.title}”`, rationale: `Due ${formatInZone(t.deadline_at, t.deadline_tz)}.`, href: `/portal/teams/${t.id}`, dueAt: t.deadline_at });
    }
  }
  for (const t of overdue) {
    actions.push({ key: `overdue_task:${t.id}`, kind: "overdue_task", title: `Overdue: ${t.title}`, rationale: "Your team is relying on this.", href: `/portal/teams/${t.pursuit_id}?tab=tasks`, dueAt: t.due_at });
  }
  for (const a of apps) {
    actions.push({ key: `application:${a.pursuit_id}`, kind: "application", title: `Review ${a.n} request(s) to join “${a.title}”`, rationale: "Businesses asked to join your team.", href: `/portal/teams/${a.pursuit_id}?tab=invitations` });
  }
  // Mandatory gaps on teams this business leads (bounded for performance).
  for (const t of myTeams.filter((x) => x.owner_member_id === member.id).slice(0, 5)) {
    const cov = await loadPursuitCoverage(t.id, t.owner_member_id);
    const gap = cov.summary.mandatoryGaps[0];
    if (gap) {
      actions.push({ key: `mandatory_gap:${t.id}`, kind: "mandatory_gap", title: `Find a partner for ${gap.label}`, rationale: `“${t.title}” is at ${cov.summary.confirmedScore ?? 0}% confirmed coverage.`, href: `/portal/teams/${t.id}?tab=partners&requirement=${gap.requirementId}`, dueAt: t.deadline_at });
    }
  }
  const capIds = caps.map((c) => c.capability_id);
  if (capIds.length > 0) {
    const opps = await matchingOpportunities(member, capIds);
    for (const o of opps.slice(0, 3)) {
      actions.push({
        key: `opportunity:${o.id}`, kind: "opportunity", title: `Evaluate “${o.title}”`,
        rationale: o.missing.length ? `You cover ${o.have.length} of ${o.needed.length} listed capabilities; Build a Team can fill the rest.` : "You cover every listed capability.",
        href: `/portal/opportunities?team=${o.id}`,
      });
    }
  }
  for (const p of plan) {
    actions.push({ key: `growth_task:${p.id}`, kind: "growth_task", title: p.title, rationale: "From your 30-day plan.", href: p.link_href ?? "/portal/growth#plan", dueAt: p.due_date });
  }
  if (capIds.length === 0) actions.push({ key: "setup:capabilities", kind: "setup", title: "Add your capabilities and evidence", rationale: "Matching and team discovery depend on them.", href: "/portal/profile/capabilities" });
  if (Number(assessment.rows[0]?.n ?? 0) === 0) actions.push({ key: "setup:assessment", kind: "setup", title: "Take the five-minute growth assessment", rationale: "Get a practical 30-day plan.", href: "/portal/growth" });

  const ranked = rankActions(actions, states.map((s) => ({ key: s.action_key, state: s.state, snoozedUntil: s.snoozed_until })), now);
  const top = ranked[0];

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <Card className="min-w-0 border-cyan/40 bg-gradient-to-br from-brand-navy to-surface p-5 sm:p-7 xl:col-span-2" aria-labelledby="next-action-heading">
        <p id="next-action-heading" className="evo-kicker">Recommended next step</p>
        {top ? (
          <>
            <h2 className="mt-3 font-display text-2xl font-bold text-white">{top.title}</h2>
            <p className="mt-1 text-sm text-slate-300">{top.rationale}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <ButtonLink href={top.href}>{actionLabels[top.kind]} →</ButtonLink>
              <form action={setActionState} className="flex flex-wrap gap-2">
                <input type="hidden" name="actionKey" value={top.key} />
                <input type="hidden" name="days" value="3" />
                <SubmitButton size="sm" variant="outline" name="op" value="snoozed">Remind me in 3 days</SubmitButton>
                <SubmitButton size="sm" variant="outline" name="op" value="dismissed">Not relevant</SubmitButton>
                {(top.kind === "growth_task" || top.kind === "setup") && <SubmitButton size="sm" variant="outline" name="op" value="done">Done</SubmitButton>}
              </form>
            </div>
            {ranked.length > 1 && (
              <details className="mt-5 border-t border-white/15 pt-3">
                <summary className="cursor-pointer py-1 text-sm font-semibold text-cyan-bright">
                  Up next · {ranked.length - 1} more
                </summary>
                <ol className="mt-2 max-h-64 divide-y divide-white/10 overflow-y-auto px-1">
                  {ranked.slice(1).map(action => (
                    <li key={action.key}>
                      <Link href={action.href} className="block py-3 text-sm hover:underline focus-visible:-outline-offset-2">
                        <span className="font-semibold">{action.title} →</span>
                        <span className="mt-1 block text-slate-300">{action.rationale}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm text-slate-300">You are up to date. Browse <Link className="text-[#22C8E5] underline" href="/portal/opportunities">opportunities</Link> or <Link className="text-[#22C8E5] underline" href="/portal/teams?view=join">teams looking for partners</Link>.</p>
        )}
      </Card>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-white">Your teams</h2>
          <ButtonLink href="/portal/teams/new" size="sm" variant="outline">+ Build a Team</ButtonLink>
        </div>
        {myTeams.length === 0 && invites.length === 0 ? (
          <p className="mt-2 text-sm text-slate-400">Looking for a partner? <Link className="text-[#22C8E5] underline" href="/portal/teams?view=join">Find a team to join</Link>.</p>
        ) : (
          <ul className="mt-3 divide-y divide-card-border text-sm">
            {invites.length > 0 && <li><Link className="text-amber-300 underline" href="/portal/teams">{invites.length} {invites.length === 1 ? "invitation" : "invitations"} waiting</Link></li>}
            {myTeams.slice(0, 5).map((t) => (
              <li key={t.id}><Link className="block py-2 font-semibold hover:text-cyan-bright" href={`/portal/teams/${t.id}`}>{t.title}<span className="block text-label font-normal text-slate-300">{PURSUIT_STATUS_LABELS[t.status]}</span></Link></li>
            ))}
          </ul>
        )}
        {(myTeams.length > 0 || invites.length > 0) && <Link href="/portal/teams" className="mt-3 inline-block text-sm font-semibold text-cyan-bright hover:underline">View all teams →</Link>}
      </Card>
    </div>
  );
}
