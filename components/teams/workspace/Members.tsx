import { changeMemberRole, removeTeamMember } from "@/app/actions/teams";
import { teamCan, TEAM_ROLES, TEAM_ROLE_LABELS, roleMatrix } from "@/lib/services/team-permissions";
import { formatDate } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { Field, SubmitButton, inputClass, StatePill } from "@/components/teams/ui";
import { activeMembers, type WorkspaceCtx } from "./types";

export function MembersTab({ ctx }: { ctx: WorkspaceCtx }) {
  const p = ctx.pursuit;
  const canManage = teamCan(ctx.role, "manage_members");
  const active = activeMembers(ctx);
  const former = ctx.teamMembers.filter((t) => t.status !== "active");
  const matrix = roleMatrix();

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h2 className="font-display text-lg font-bold text-white">Team members ({active.length})</h2>
        <ul className="mt-3 flex flex-col gap-3">
          {active.map((t) => {
            const isSelf = t.member_id === ctx.member.id;
            return (
              <li key={t.member_id} className="rounded-lg border border-white/10 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-white">{t.business_name}</span>
                  <StatePill state={t.role === "owner" ? "confirmed" : "potential"}>{TEAM_ROLE_LABELS[t.role]}</StatePill>
                  {isSelf && <span className="text-[11px] text-slate-400">(your business)</span>}
                </div>
                {t.team_role_label && <p className="text-xs text-slate-300">{t.team_role_label}</p>}
                {t.responsibilities && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-400">{t.responsibilities}</p>}
                <p className="mt-1 text-[11px] text-slate-500">Joined {formatDate(t.joined_at)}{t.contact_name ? ` · Contact: ${t.contact_name}` : ""}</p>
                {t.role !== "owner" && (
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    {canManage && !isSelf && (
                      <form action={changeMemberRole} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="pursuitId" value={p.id} />
                        <input type="hidden" name="memberId" value={t.member_id} />
                        <Field label="Role" htmlFor={`role-${t.member_id}`}>
                          <select id={`role-${t.member_id}`} name="role" defaultValue={t.role} className={inputClass}>
                            {TEAM_ROLES.filter((r) => r !== "owner").map((r) => <option key={r} value={r}>{TEAM_ROLE_LABELS[r]}</option>)}
                          </select>
                        </Field>
                        <SubmitButton size="sm" variant="outline">Change role</SubmitButton>
                      </form>
                    )}
                    {(canManage || isSelf) && (
                      <form action={removeTeamMember}>
                        <input type="hidden" name="pursuitId" value={p.id} />
                        <input type="hidden" name="memberId" value={t.member_id} />
                        <SubmitButton
                          size="sm"
                          variant="danger"
                          confirmMessage={isSelf ? "Leave this team? You will lose access immediately." : `Remove ${t.business_name}? Their access ends and their coverage stops counting.`}
                        >
                          {isSelf ? "Leave team" : "Remove"}
                        </SubmitButton>
                      </form>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {former.length > 0 && (
        <Card>
          <h2 className="font-display text-base font-bold text-white">Former participants</h2>
          <p className="text-[11px] text-slate-400">History is kept. Former participants have no access and their coverage no longer counts.</p>
          <ul className="mt-2 flex flex-col gap-1 text-xs text-slate-300">
            {former.map((t) => (
              <li key={t.member_id}>{t.business_name} — {t.status === "left" ? "left" : "removed"} {formatDate(t.ended_at)}</li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="font-display text-base font-bold text-white">What each role can do</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <caption className="sr-only">Team role permissions</caption>
            <thead className="text-slate-400"><tr><th scope="col" className="py-1 pr-3">Role</th><th scope="col" className="py-1">Permissions</th></tr></thead>
            <tbody>
              {TEAM_ROLES.map((r) => (
                <tr key={r} className="border-t border-white/10">
                  <th scope="row" className="py-1 pr-3 font-semibold text-white">{TEAM_ROLE_LABELS[r]}</th>
                  <td className="py-1 text-slate-300">{matrix[r].map((c) => c.replace(/_/g, " ")).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
