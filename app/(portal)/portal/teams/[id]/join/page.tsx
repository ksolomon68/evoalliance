import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/auth/session";
import { query, queryOne } from "@/lib/db/mysql";
import { getTeamAccess, canSeeRecruitingSummary } from "@/lib/teams/access";
import { loadOpenOpportunity, opportunityClosed } from "@/lib/teams/opportunity";
import { applyToTeam } from "@/app/actions/teams";
import { isRecruitable, PURSUIT_STATUS_LABELS } from "@/lib/services/team-permissions";
import { formatInZone } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { Field, Notice, SubmitButton, inputClass } from "@/components/teams/ui";

/**
 * Recruiting summary for non-members. Shows only the public summary and open
 * roles: never tasks, files, discussion, coverage evidence or financials.
 */
export default async function JoinTeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const member = await requireMember();
  const access = await getTeamAccess(id, member);
  if (!access) notFound();
  if (access.role) redirect(`/portal/teams/${id}`);
  const p = access.pursuit;
  if (!canSeeRecruitingSummary(p)) notFound();

  const opp = p.opportunity_id ? await loadOpenOpportunity(p.opportunity_id, member.orgId) : null;
  const closed = !isRecruitable(p.status) || (!!p.opportunity_id && (!opp || opportunityClosed(opp)));
  const [lead, openRoles, pending] = await Promise.all([
    queryOne<{ business_name: string }>("SELECT business_name FROM members WHERE id = ?", [p.owner_member_id]),
    // Open roles = unconfirmed, non-optional requirements (labels only).
    query<{ id: string; label: string; importance: string }>(
      `SELECT r.id, r.label, r.importance FROM team_requirements r
       WHERE r.pursuit_id = ? AND r.suggestion_state IN ('manual','approved') AND r.importance <> 'optional'
         AND NOT EXISTS (SELECT 1 FROM team_requirement_coverage c INNER JOIN team_members tm ON tm.pursuit_id = c.pursuit_id AND tm.member_id = c.member_id AND tm.status = 'active'
                         WHERE c.requirement_id = r.id AND c.status = 'confirmed')
       ORDER BY r.sort_order, r.created_at`,
      [id]
    ),
    queryOne<{ id: string }>("SELECT id FROM team_applications WHERE pursuit_id = ? AND applicant_member_id = ? AND status = 'pending'", [id, member.id]),
  ]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <Link href="/portal/teams?view=join" className="text-xs text-slate-400 hover:text-white">← Find a team to join</Link>
      <Notice notice={sp.notice} error={sp.error} />
      <Card>
        <p className="text-xs uppercase tracking-wider text-slate-400">{p.kind === "alliance" ? "Strategic alliance" : "Opportunity pursuit"} · {PURSUIT_STATUS_LABELS[p.status]}</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-white">{p.title}</h1>
        <p className="mt-1 text-sm text-slate-300">Led by {lead?.business_name ?? "an EVOALLIANCE member"}{p.location ? ` · ${p.location}` : ""}</p>
        {p.deadline_at && <p className="mt-1 text-xs text-slate-300">Deadline: {formatInZone(p.deadline_at, p.deadline_tz)}</p>}
        {p.scope && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-200">{p.scope}</p>}
        <h2 className="mt-4 text-sm font-bold text-white">Open roles</h2>
        {openRoles.length === 0 ? <p className="text-xs text-slate-400">No specific roles listed.</p> : (
          <ul className="mt-1 list-disc pl-5 text-sm text-slate-200">{openRoles.map((r) => <li key={r.id}>{r.label} <span className="text-xs text-slate-400">({r.importance})</span></li>)}</ul>
        )}
        <p className="mt-3 text-[11px] text-slate-400">Only this summary is shared. Workspace materials stay private to the team.</p>
      </Card>

      <Card>
        <h2 className="font-display text-lg font-bold text-white">Ask to join</h2>
        {closed ? (
          <p className="mt-2 text-sm text-slate-300">This team is no longer accepting applications{p.opportunity_id ? " (the opportunity has closed or the team stopped recruiting)" : ""}.</p>
        ) : pending ? (
          <p className="mt-2 text-sm text-slate-300">Your application is pending. The team lead will review it.</p>
        ) : !member.canActForBusiness ? (
          <p className="mt-2 text-sm text-slate-300">Billing contacts cannot apply on behalf of the business.</p>
        ) : (
          <form action={applyToTeam} className="mt-3 grid gap-3">
            <input type="hidden" name="pursuitId" value={id} />
            <Field label="Role you can fill" htmlFor="ap-req">
              <select id="ap-req" name="requirementId" className={inputClass}>
                <option value="">General / other</option>
                {openRoles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </Field>
            <Field label="Proposed role title" htmlFor="ap-role"><input id="ap-role" name="roleLabel" maxLength={160} className={inputClass} /></Field>
            <Field label="Why your business fits" htmlFor="ap-msg" hint="Point to capabilities and evidence on your profile. Do not include confidential pricing.">
              <textarea id="ap-msg" name="message" rows={4} maxLength={2000} className={inputClass} />
            </Field>
            <div><SubmitButton>Send request</SubmitButton></div>
          </form>
        )}
      </Card>
    </div>
  );
}
