import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth/session";
import { query, queryOne, execute } from "@/lib/db/mysql";
import { getTeamAccess } from "@/lib/teams/access";
import { respondToInvitation, postInvitationMessage } from "@/app/actions/teams";
import { effectiveInvitationStatus, TEAM_ROLE_LABELS, type InvitationStatus, type TeamRole } from "@/lib/services/team-permissions";
import { parseStringArrayJson } from "@/lib/services/matchmaking";
import { formatInZone } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { Field, Notice, SubmitButton, inputClass, Money } from "@/components/teams/ui";

export default async function InvitationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const member = await requireMember();
  const inv = await queryOne<{
    id: string; pursuit_id: string; invited_member_id: string | null; status: InvitationStatus; expires_at: Date | null;
    requested_role: TeamRole; team_role_label: string | null; responsibilities: string | null; qualifications: string | null;
    opportunity_summary: string | null; personal_message: string | null; requirement_ids_json: unknown; decline_reason: string | null;
    title: string; deadline_at: Date | null; deadline_tz: string | null; estimated_value: string | null; currency: string | null;
    lead_name: string; org_id: string;
  }>(
    `SELECT i.*, p.title, p.deadline_at, p.deadline_tz, p.estimated_value, p.currency, p.org_id, mb.business_name AS lead_name
     FROM team_invitations i INNER JOIN team_pursuits p ON p.id = i.pursuit_id INNER JOIN members mb ON mb.id = p.owner_member_id
     WHERE i.id = ?`,
    [id]
  );
  if (!inv || inv.org_id !== member.orgId) notFound();
  const access = await getTeamAccess(inv.pursuit_id, member);
  const isRecipient = inv.invited_member_id === member.id && member.canActForBusiness;
  const isManager = access?.role === "owner" || access?.role === "administrator";
  // Other businesses get the same 404 as a missing invitation.
  if (!isRecipient && !isManager) notFound();

  // Opening the invitation marks it viewed (compare-and-set; no effect once answered).
  if (isRecipient && inv.status === "pending") {
    await execute("UPDATE team_invitations SET status = 'viewed', viewed_at = NOW() WHERE id = ? AND status = 'pending'", [id]);
    inv.status = "viewed";
  }
  const status = effectiveInvitationStatus(inv.status, inv.expires_at);
  const open = status === "pending" || status === "viewed";
  const reqIds = parseStringArrayJson(inv.requirement_ids_json);
  const [requirements, messages] = await Promise.all([
    reqIds.length
      ? query<{ id: string; label: string; importance: string }>(
          `SELECT id, label, importance FROM team_requirements WHERE pursuit_id = ? AND id IN (${reqIds.map(() => "?").join(",")})`,
          [inv.pursuit_id, ...reqIds]
        )
      : Promise.resolve([]),
    query<{ id: string; body: string; created_at: Date; business_name: string | null }>(
      `SELECT im.id, im.body, im.created_at, mb.business_name FROM team_invitation_messages im
       LEFT JOIN members mb ON mb.id = im.author_member_id WHERE im.invitation_id = ? ORDER BY im.created_at`,
      [id]
    ),
  ]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <Link href={isManager ? `/portal/teams/${inv.pursuit_id}?tab=invitations` : "/portal/teams"} className="text-xs text-slate-400 hover:text-white">← Back</Link>
      <Notice notice={sp.notice} error={sp.error} />
      <Card>
        <p className="text-xs uppercase tracking-wider text-slate-400">Team invitation · {status}</p>
        <h1 className="mt-1 font-display text-xl font-bold text-white">{inv.lead_name} invited {isRecipient ? "your business" : "a business"} to join “{inv.title}”</h1>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-slate-400">Role</dt><dd className="text-white">{inv.team_role_label ?? TEAM_ROLE_LABELS[inv.requested_role]} <span className="text-xs text-slate-400">({TEAM_ROLE_LABELS[inv.requested_role]} permissions)</span></dd></div>
          <div><dt className="text-xs text-slate-400">Respond by</dt><dd className="text-white">{inv.expires_at ? formatInZone(inv.expires_at, inv.deadline_tz) : "—"}</dd></div>
          <div><dt className="text-xs text-slate-400">Submission deadline</dt><dd className="text-white">{inv.deadline_at ? formatInZone(inv.deadline_at, inv.deadline_tz) : "Not set"}</dd></div>
          <div><dt className="text-xs text-slate-400">Estimated value</dt><dd className="text-white"><Money amount={inv.estimated_value} currency={inv.currency} /></dd></div>
          {inv.responsibilities && <div className="sm:col-span-2"><dt className="text-xs text-slate-400">Responsibilities</dt><dd className="whitespace-pre-wrap text-slate-200">{inv.responsibilities}</dd></div>}
          {inv.qualifications && <div className="sm:col-span-2"><dt className="text-xs text-slate-400">Required qualifications</dt><dd className="whitespace-pre-wrap text-slate-200">{inv.qualifications}</dd></div>}
          {inv.opportunity_summary && <div className="sm:col-span-2"><dt className="text-xs text-slate-400">Opportunity summary</dt><dd className="whitespace-pre-wrap text-slate-200">{inv.opportunity_summary}</dd></div>}
          {requirements.length > 0 && (
            <div className="sm:col-span-2"><dt className="text-xs text-slate-400">You are asked to cover</dt>
              <dd className="text-slate-200">{requirements.map((r) => `${r.label} (${r.importance})`).join(", ")}<span className="block text-[11px] text-slate-400">After you join, these appear as claims for the lead to confirm against your evidence.</span></dd></div>
          )}
          {inv.personal_message && <div className="sm:col-span-2"><dt className="text-xs text-slate-400">Message</dt><dd className="whitespace-pre-wrap text-slate-200">{inv.personal_message}</dd></div>}
          {inv.decline_reason && <div className="sm:col-span-2"><dt className="text-xs text-slate-400">Decline reason</dt><dd className="text-slate-200">{inv.decline_reason}</dd></div>}
        </dl>
        <p className="mt-3 text-[11px] text-slate-400">Joining a team does not create a contract, guarantee an award or establish procurement eligibility.</p>
        {isRecipient && open && (
          <div className="mt-4 flex flex-col gap-3">
            <form action={respondToInvitation}>
              <input type="hidden" name="invitationId" value={id} />
              <SubmitButton name="decision" value="accept" pendingLabel="Joining…">Accept and join the team</SubmitButton>
            </form>
            <form action={respondToInvitation} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="invitationId" value={id} />
              <Field label="Reason for declining (optional)" htmlFor="decline-reason"><input id="decline-reason" name="reason" maxLength={500} className={inputClass} /></Field>
              <SubmitButton name="decision" value="decline" variant="danger">Decline</SubmitButton>
            </form>
          </div>
        )}
        {!open && <p className="mt-4 text-sm text-slate-300">This invitation is {status} and can no longer be answered.</p>}
      </Card>

      <Card>
        <h2 className="font-display text-base font-bold text-white">Questions and clarifications</h2>
        {messages.length === 0 ? <p className="mt-2 text-xs text-slate-400">No messages yet.</p> : (
          <ul className="mt-2 flex flex-col gap-2">
            {messages.map((m) => (
              <li key={m.id} className="rounded-lg border border-white/10 p-2 text-xs">
                <p className="text-slate-400">{m.business_name ?? "EVOALLIANCE"} · {formatInZone(m.created_at, inv.deadline_tz)}</p>
                <p className="mt-1 whitespace-pre-wrap text-slate-200">{m.body}</p>
              </li>
            ))}
          </ul>
        )}
        {open && (
          <form action={postInvitationMessage} className="mt-3 flex flex-col gap-2">
            <input type="hidden" name="invitationId" value={id} />
            <label htmlFor="inv-q" className="text-xs font-semibold text-slate-200">Ask a question</label>
            <textarea id="inv-q" name="body" rows={2} required minLength={2} maxLength={2000} className={inputClass} />
            <div><SubmitButton size="sm">Send</SubmitButton></div>
          </form>
        )}
      </Card>
    </div>
  );
}
