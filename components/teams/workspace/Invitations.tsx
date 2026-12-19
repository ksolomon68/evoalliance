import crypto from "node:crypto";
import Link from "next/link";
import { query } from "@/lib/db/mysql";
import { sendInvitation, sendDraftInvitation, withdrawInvitation, reviewApplication } from "@/app/actions/teams";
import {
  teamCan,
  effectiveInvitationStatus,
  isRecruitable,
  TEAM_ROLES,
  TEAM_ROLE_LABELS,
  type InvitationStatus,
} from "@/lib/services/team-permissions";
import { formatInZone } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { Field, SubmitButton, inputClass, EmptyState, StatePill } from "@/components/teams/ui";
import type { WorkspaceCtx } from "./types";

type InviteRow = {
  id: string;
  invited_member_id: string | null;
  invited_email: string | null;
  invited_business_name: string | null;
  requested_role: string;
  team_role_label: string | null;
  status: InvitationStatus;
  expires_at: Date | null;
  sent_at: Date | null;
  viewed_at: Date | null;
  responded_at: Date | null;
  decline_reason: string | null;
  created_at: Date;
  message_count: number;
};

type AppRow = {
  id: string;
  applicant_member_id: string;
  business_name: string;
  proposed_role_label: string | null;
  message: string | null;
  status: string;
  created_at: Date;
  requirement_label: string | null;
};

const INVITE_TONE: Record<InvitationStatus, string> = {
  draft: "unknown",
  pending: "potential",
  viewed: "potential",
  accepted: "confirmed",
  declined: "missing",
  expired: "missing",
  withdrawn: "missing",
};

export async function InvitationsTab({ ctx }: { ctx: WorkspaceCtx }) {
  const p = ctx.pursuit;
  const canInvite = teamCan(ctx.role, "invite");
  const tz = p.deadline_tz || "America/Chicago";

  const [invites, apps, requirements, candidates] = await Promise.all([
    query<InviteRow>(
      `SELECT i.id, i.invited_member_id, i.invited_email, COALESCE(mb.business_name, i.invited_business_name) AS invited_business_name,
              i.requested_role, i.team_role_label, i.status, i.expires_at, i.sent_at, i.viewed_at, i.responded_at,
              i.decline_reason, i.created_at,
              (SELECT COUNT(*) FROM team_invitation_messages im WHERE im.invitation_id = i.id) AS message_count
       FROM team_invitations i LEFT JOIN members mb ON mb.id = i.invited_member_id
       WHERE i.pursuit_id = ? ORDER BY i.created_at DESC`,
      [p.id]
    ),
    canInvite
      ? query<AppRow>(
          `SELECT a.id, a.applicant_member_id, mb.business_name, a.proposed_role_label, a.message, a.status, a.created_at, r.label AS requirement_label
           FROM team_applications a INNER JOIN members mb ON mb.id = a.applicant_member_id
           LEFT JOIN team_requirements r ON r.id = a.requirement_id
           WHERE a.pursuit_id = ? ORDER BY a.status = 'pending' DESC, a.created_at DESC`,
          [p.id]
        )
      : Promise.resolve([] as AppRow[]),
    query<{ id: string; label: string; importance: string }>(
      "SELECT id, label, importance FROM team_requirements WHERE pursuit_id = ? AND suggestion_state IN ('manual','approved') ORDER BY sort_order, created_at",
      [p.id]
    ),
    canInvite
      ? query<{ id: string; business_name: string }>(
          `SELECT mb.id, mb.business_name FROM members mb LEFT JOIN business_profiles bp ON bp.member_id = mb.id
           WHERE mb.org_id = ? AND mb.status = 'active' AND mb.id <> ?
             AND COALESCE(bp.visibility_level, 'members_only') <> 'private'
             AND mb.id NOT IN (SELECT member_id FROM team_members WHERE pursuit_id = ? AND status = 'active')
           ORDER BY mb.business_name`,
          [ctx.member.orgId, ctx.member.id, p.id]
        )
      : Promise.resolve([] as { id: string; business_name: string }[]),
  ]);

  const recruiting = isRecruitable(p.status);
  const prefillMember = ctx.inviteMemberId && candidates.some((c) => c.id === ctx.inviteMemberId) ? ctx.inviteMemberId : "";
  const prefillReqs = new Set(ctx.inviteRequirementIds ?? []);
  // A fresh key per render: a double-submit or refresh-resubmit is recorded once.
  const idempotencyKey = crypto.randomUUID();

  return (
    <div className="flex flex-col gap-6">
      {canInvite && (
        <Card>
          <h2 className="font-display text-lg font-bold text-white">Invite a business</h2>
          {!recruiting ? (
            <p className="mt-2 text-sm text-slate-300">This pursuit is no longer recruiting, so new invitations are disabled.</p>
          ) : (
            <form action={sendInvitation} className="mt-3 grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="pursuitId" value={p.id} />
              <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
              <Field label="EVOALLIANCE member" htmlFor="inv-member" hint="Only businesses that allow member visibility are listed.">
                <select id="inv-member" name="memberId" defaultValue={prefillMember} className={inputClass}>
                  <option value="">— Invite by email instead —</option>
                  {candidates.map((c) => <option key={c.id} value={c.id}>{c.business_name}</option>)}
                </select>
              </Field>
              <Field label="Or email (outside EVOALLIANCE)" htmlFor="inv-email" hint="Used only when no member is selected.">
                <input id="inv-email" name="email" type="email" autoComplete="off" className={inputClass} />
              </Field>
              <Field label="Business name (email invitations)" htmlFor="inv-bname">
                <input id="inv-bname" name="businessName" className={inputClass} />
              </Field>
              <Field label="Team role (permissions)" htmlFor="inv-role">
                <select id="inv-role" name="requestedRole" defaultValue="contributor" className={inputClass}>
                  {TEAM_ROLES.filter((r) => r !== "owner").map((r) => <option key={r} value={r}>{TEAM_ROLE_LABELS[r]}</option>)}
                </select>
              </Field>
              <Field label="Role on the team" htmlFor="inv-label" hint="For example: Electrical subcontractor">
                <input id="inv-label" name="teamRoleLabel" maxLength={160} className={inputClass} />
              </Field>
              <Field label={`Respond by (${tz})`} htmlFor="inv-by" hint="Defaults to 14 days.">
                <input id="inv-by" name="respondBy" type="datetime-local" className={inputClass} />
              </Field>
              <Field label="Responsibilities" htmlFor="inv-resp" className="sm:col-span-2">
                <textarea id="inv-resp" name="responsibilities" rows={3} className={inputClass} />
              </Field>
              <Field label="Required qualifications" htmlFor="inv-q" className="sm:col-span-2">
                <textarea id="inv-q" name="qualifications" rows={2} defaultValue={p.qualifications ?? ""} className={inputClass} />
              </Field>
              {requirements.length > 0 && (
                <fieldset className="sm:col-span-2">
                  <legend className="text-xs font-semibold text-slate-200">Requirements this business is asked to cover</legend>
                  <p className="text-[11px] text-slate-400">They become claims to review after acceptance. An invitation never changes confirmed coverage.</p>
                  <div className="mt-2 grid gap-1 sm:grid-cols-2">
                    {requirements.map((r) => (
                      <label key={r.id} className="flex items-center gap-2 text-xs text-slate-200">
                        <input type="checkbox" name="requirementIds" value={r.id} defaultChecked={prefillReqs.has(r.id)} />
                        {r.label} <span className="text-slate-500">({r.importance})</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <Field label="Personal message" htmlFor="inv-msg" className="sm:col-span-2">
                <textarea id="inv-msg" name="personalMessage" rows={3} className={inputClass} />
              </Field>
              <label className="flex items-start gap-2 text-xs text-slate-200 sm:col-span-2">
                <input type="checkbox" name="confirmExternal" className="mt-0.5" />
                <span>I confirm I want EVOALLIANCE to email this person outside the platform (required for email invitations; not needed for drafts or members).</span>
              </label>
              <p className="text-[11px] text-slate-400 sm:col-span-2">
                Joining a team does not create a contract, guarantee an award or establish procurement eligibility. Do not include confidential pricing in an invitation.
              </p>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <SubmitButton name="intent" value="send" pendingLabel="Sending…">Send invitation</SubmitButton>
                <SubmitButton name="intent" value="draft" variant="outline">Save as draft</SubmitButton>
              </div>
            </form>
          )}
        </Card>
      )}

      <Card>
        <h2 className="font-display text-lg font-bold text-white">Invitations</h2>
        {invites.length === 0 ? (
          <div className="mt-3"><EmptyState title="No invitations yet">{canInvite ? <>Find partners for your gaps on the <Link className="text-[#22C8E5] underline" href="?tab=partners">Find partners</Link> tab.</> : null}</EmptyState></div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Invitations sent by this team</caption>
              <thead className="text-slate-400">
                <tr><th scope="col" className="py-1 pr-3">Business</th><th scope="col" className="py-1 pr-3">Role</th><th scope="col" className="py-1 pr-3">Status</th><th scope="col" className="py-1 pr-3">Expires</th><th scope="col" className="py-1">Actions</th></tr>
              </thead>
              <tbody>
                {invites.map((i) => {
                  const st = effectiveInvitationStatus(i.status, i.expires_at);
                  const open = st === "draft" || st === "pending" || st === "viewed";
                  return (
                    <tr key={i.id} className="border-t border-white/10 align-top">
                      <td className="py-2 pr-3 text-white">
                        {i.invited_business_name ?? i.invited_email}
                        {!i.invited_member_id && <span className="block text-[11px] text-slate-400">External: {i.invited_email}</span>}
                      </td>
                      <td className="py-2 pr-3 text-slate-300">{i.team_role_label ?? TEAM_ROLE_LABELS[i.requested_role as keyof typeof TEAM_ROLE_LABELS] ?? i.requested_role}</td>
                      <td className="py-2 pr-3">
                        <StatePill state={INVITE_TONE[st]}>{st}</StatePill>
                        {i.decline_reason && <span className="block text-[11px] text-slate-400">Reason: {i.decline_reason}</span>}
                        {Number(i.message_count) > 0 && i.invited_member_id && (
                          <span className="block text-[11px] text-slate-400">{i.message_count} question(s) — <Link className="text-[#22C8E5] underline" href={`/portal/teams/invitations/${i.id}`}>open thread</Link></span>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-slate-300">{i.expires_at ? formatInZone(i.expires_at, tz) : "—"}</td>
                      <td className="py-2">
                        {canInvite && open && (
                          <div className="flex flex-wrap gap-2">
                            {st === "draft" && (
                              <form action={sendDraftInvitation} className="flex flex-wrap items-center gap-2">
                                <input type="hidden" name="pursuitId" value={p.id} />
                                <input type="hidden" name="invitationId" value={i.id} />
                                {!i.invited_member_id && (
                                  <label className="flex items-center gap-1 text-[11px] text-slate-300">
                                    <input type="checkbox" name="confirmExternal" /> confirm external email
                                  </label>
                                )}
                                <SubmitButton size="sm">Send</SubmitButton>
                              </form>
                            )}
                            <form action={withdrawInvitation}>
                              <input type="hidden" name="pursuitId" value={p.id} />
                              <input type="hidden" name="invitationId" value={i.id} />
                              <SubmitButton size="sm" variant="danger" confirmMessage="Withdraw this invitation?">Withdraw</SubmitButton>
                            </form>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {canInvite && (
        <Card>
          <h2 className="font-display text-lg font-bold text-white">Requests to join</h2>
          {apps.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400">
              {p.recruitment_open && p.visibility !== "private"
                ? "No requests yet. Member businesses can find this team under Build a Team → Find a team to join."
                : "Turn on recruiting and make the team member-visible in Settings to receive requests."}
            </p>
          ) : (
            <ul className="mt-3 flex flex-col gap-3">
              {apps.map((a) => (
                <li key={a.id} className="rounded-lg border border-white/10 p-3 text-xs">
                  <p className="font-semibold text-white">{a.business_name} <StatePill state={a.status === "accepted" ? "confirmed" : a.status === "pending" ? "potential" : "missing"}>{a.status}</StatePill></p>
                  {a.proposed_role_label && <p className="text-slate-300">Proposed role: {a.proposed_role_label}</p>}
                  {a.requirement_label && <p className="text-slate-300">For requirement: {a.requirement_label}</p>}
                  {a.message && <p className="mt-1 whitespace-pre-wrap text-slate-300">{a.message}</p>}
                  {a.status === "pending" && (
                    <form action={reviewApplication} className="mt-2 flex flex-wrap items-end gap-2">
                      <input type="hidden" name="pursuitId" value={p.id} />
                      <input type="hidden" name="applicationId" value={a.id} />
                      <Field label="Role if accepted" htmlFor={`app-role-${a.id}`}>
                        <select id={`app-role-${a.id}`} name="role" defaultValue="contributor" className={inputClass}>
                          {TEAM_ROLES.filter((r) => r !== "owner").map((r) => <option key={r} value={r}>{TEAM_ROLE_LABELS[r]}</option>)}
                        </select>
                      </Field>
                      <SubmitButton size="sm" name="decision" value="accept">Accept</SubmitButton>
                      <SubmitButton size="sm" variant="danger" name="decision" value="decline">Decline</SubmitButton>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
