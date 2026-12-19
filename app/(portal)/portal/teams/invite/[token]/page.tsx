import crypto from "node:crypto";
import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { queryOne } from "@/lib/db/mysql";
import { acceptExternalInvitation } from "@/app/actions/teams";
import { effectiveInvitationStatus, TEAM_ROLE_LABELS, type InvitationStatus, type TeamRole } from "@/lib/services/team-permissions";
import { formatInZone } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { Notice, SubmitButton } from "@/components/teams/ui";

export default async function ExternalInvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  const member = await requireMember();
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  const inv = await queryOne<{
    id: string; invited_email: string | null; status: InvitationStatus; expires_at: Date | null; token_used_at: Date | null;
    requested_role: TeamRole; team_role_label: string | null; responsibilities: string | null; personal_message: string | null;
    opportunity_summary: string | null; title: string; deadline_at: Date | null; deadline_tz: string | null; lead_name: string; org_id: string;
  }>(
    `SELECT i.id, i.invited_email, i.status, i.expires_at, i.token_used_at, i.requested_role, i.team_role_label, i.responsibilities,
            i.personal_message, i.opportunity_summary, p.title, p.deadline_at, p.deadline_tz, mb.business_name AS lead_name, p.org_id
     FROM team_invitations i INNER JOIN team_pursuits p ON p.id = i.pursuit_id INNER JOIN members mb ON mb.id = p.owner_member_id
     WHERE i.token_hash = ?`,
    [hash]
  );
  const userEmail = (await queryOne<{ email: string }>("SELECT email FROM users WHERE id = ?", [member.userId]))?.email?.toLowerCase();

  // Same response for unknown tokens, other chapters and mismatched recipients:
  // nothing about the team is revealed to the wrong person.
  if (!inv || inv.org_id !== member.orgId || !inv.invited_email || inv.invited_email.toLowerCase() !== userEmail) {
    return (
      <Card className="mx-auto max-w-xl">
        <h1 className="font-display text-xl font-bold text-white">Invitation unavailable</h1>
        <p className="mt-2 text-sm text-slate-300">
          This link is invalid, or it was sent to a different email address. Sign in with the address the invitation was sent to, or ask the team lead to send a new invitation.
        </p>
        <Link href="/portal/teams" className="mt-4 inline-block text-sm text-[#22C8E5] underline">Go to Build a Team</Link>
      </Card>
    );
  }
  const status = inv.token_used_at && inv.status !== "accepted" ? "expired" : effectiveInvitationStatus(inv.status, inv.expires_at);
  const open = status === "pending" || status === "viewed";

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <Notice notice={sp.notice} error={sp.error} />
      <Card>
        <p className="text-xs uppercase tracking-wider text-slate-400">Team invitation</p>
        <h1 className="mt-1 font-display text-xl font-bold text-white">{inv.lead_name} invited your business to join “{inv.title}”</h1>
        <dl className="mt-3 grid gap-2 text-sm">
          <div><dt className="text-xs text-slate-400">Role</dt><dd className="text-white">{inv.team_role_label ?? TEAM_ROLE_LABELS[inv.requested_role]}</dd></div>
          {inv.responsibilities && <div><dt className="text-xs text-slate-400">Responsibilities</dt><dd className="whitespace-pre-wrap text-slate-200">{inv.responsibilities}</dd></div>}
          {inv.opportunity_summary && <div><dt className="text-xs text-slate-400">Opportunity</dt><dd className="whitespace-pre-wrap text-slate-200">{inv.opportunity_summary}</dd></div>}
          {inv.personal_message && <div><dt className="text-xs text-slate-400">Message</dt><dd className="whitespace-pre-wrap text-slate-200">{inv.personal_message}</dd></div>}
          {inv.deadline_at && <div><dt className="text-xs text-slate-400">Submission deadline</dt><dd className="text-white">{formatInZone(inv.deadline_at, inv.deadline_tz)}</dd></div>}
          {inv.expires_at && <div><dt className="text-xs text-slate-400">Respond by</dt><dd className="text-white">{formatInZone(inv.expires_at, inv.deadline_tz)}</dd></div>}
        </dl>
        <p className="mt-3 text-[11px] text-slate-400">Joining a team does not create a contract, guarantee an award or establish procurement eligibility. You will join as {member.businessName}.</p>
        {open ? (
          <form action={acceptExternalInvitation} className="mt-4 flex gap-2">
            <input type="hidden" name="token" value={token} />
            <SubmitButton name="decision" value="accept" pendingLabel="Joining…">Accept and join</SubmitButton>
            <SubmitButton name="decision" value="decline" variant="danger">Decline</SubmitButton>
          </form>
        ) : (
          <p className="mt-4 rounded-lg border border-white/10 p-3 text-sm text-slate-200">This invitation is {status}. {status === "accepted" ? "Open the team from Build a Team." : "Ask the team lead for a new invitation."}</p>
        )}
      </Card>
    </div>
  );
}
