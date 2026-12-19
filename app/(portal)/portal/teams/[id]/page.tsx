import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/auth/session";
import { query } from "@/lib/db/mysql";
import { getTeamAccess, canSeeRecruitingSummary } from "@/lib/teams/access";
import { PURSUIT_STATUS_LABELS, teamCan } from "@/lib/services/team-permissions";
import { Badge } from "@/components/ui/Badge";
import { Notice } from "@/components/teams/ui";
import { formatInZone } from "@/lib/time";
import type { WorkspaceCtx, TeamMemberRow } from "@/components/teams/workspace/types";
import { OverviewTab } from "@/components/teams/workspace/Overview";
import { RequirementsTab } from "@/components/teams/workspace/Requirements";
import { PartnersTab } from "@/components/teams/workspace/Partners";
import { InvitationsTab } from "@/components/teams/workspace/Invitations";
import { MembersTab } from "@/components/teams/workspace/Members";
import { TasksTab } from "@/components/teams/workspace/Tasks";
import { DiscussionTab } from "@/components/teams/workspace/Discussion";
import { FilesTab } from "@/components/teams/workspace/Files";
import { OutcomeTab } from "@/components/teams/workspace/Outcome";
import { ActivityTab, SettingsTab } from "@/components/teams/workspace/ActivitySettings";

const TABS = [
  ["overview", "Overview"],
  ["requirements", "Requirements & coverage"],
  ["partners", "Find partners"],
  ["invitations", "Invitations"],
  ["members", "Team"],
  ["tasks", "Tasks & proposal"],
  ["discussion", "Discussion"],
  ["files", "Files"],
  ["outcome", "Outcome"],
  ["activity", "Activity"],
  ["settings", "Settings"],
] as const;

type Tab = (typeof TABS)[number][0];

export default async function TeamWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; notice?: string; error?: string; requirement?: string; invite?: string; req?: string | string[] }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const member = await requireMember();
  const access = await getTeamAccess(id, member);
  if (!access) notFound();
  if (!access.role) {
    // Non-members (including removed members) never see the workspace.
    if (canSeeRecruitingSummary(access.pursuit)) redirect(`/portal/teams/${id}/join`);
    notFound();
  }
  const tab: Tab = (TABS.map((t) => t[0]) as string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "overview";
  const p = access.pursuit;

  const teamMembers = await query<TeamMemberRow>(
    `SELECT tm.member_id, tm.role, tm.team_role_label, tm.responsibilities, tm.status, tm.joined_at, tm.ended_at,
            mb.business_name, mb.contact_name
     FROM team_members tm INNER JOIN members mb ON mb.id = tm.member_id
     WHERE tm.pursuit_id = ? ORDER BY tm.status = 'active' DESC, tm.role = 'owner' DESC, mb.business_name`,
    [id]
  );

  const ctx: WorkspaceCtx = {
    pursuit: p,
    role: access.role,
    member,
    teamMembers,
    focusRequirement: sp.requirement ?? null,
    inviteMemberId: sp.invite ?? null,
    inviteRequirementIds: Array.isArray(sp.req) ? sp.req : sp.req ? [sp.req] : [],
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/portal/teams" className="text-xs text-slate-400 hover:text-white">← Build a Team</Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge tone="teal">{p.kind === "alliance" ? "Strategic alliance" : "Opportunity pursuit"}</Badge>
          <Badge tone="muted">{PURSUIT_STATUS_LABELS[p.status]}</Badge>
          <Badge tone="muted">{p.visibility === "private" ? "Private" : p.visibility === "members" ? "Member-visible" : "Public"}{p.recruitment_open ? " · recruiting" : ""}</Badge>
          <span className="text-xs text-slate-400">Your role: {access.role.replace("_", " ")}</span>
        </div>
        <h1 className="mt-2 font-display text-2xl font-bold text-white">{p.title}</h1>
        {p.deadline_at && <p className="mt-1 text-xs text-slate-300">Deadline: {formatInZone(p.deadline_at, p.deadline_tz)}</p>}
        {p.opportunity_changed_at && (
          <p role="alert" className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            The linked opportunity changed or closed on {formatInZone(p.opportunity_changed_at, p.deadline_tz)}. Review it before continuing. Your pursuit history is preserved.
          </p>
        )}
      </div>

      <nav aria-label="Workspace sections" className="-mx-1 flex gap-1 overflow-x-auto border-b border-white/10 pb-px">
        {TABS.filter(([k]) => k !== "settings" || teamCan(access.role, "edit_pursuit")).map(([k, label]) => (
          <Link
            key={k}
            href={`/portal/teams/${id}?tab=${k}`}
            aria-current={tab === k ? "page" : undefined}
            className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#22C8E5] sm:text-sm ${
              tab === k ? "border-[#22C8E5] text-white" : "border-transparent text-slate-400 hover:text-white"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>

      <Notice notice={sp.notice} error={sp.error} />

      {tab === "overview" && <OverviewTab ctx={ctx} />}
      {tab === "requirements" && <RequirementsTab ctx={ctx} />}
      {tab === "partners" && <PartnersTab ctx={ctx} />}
      {tab === "invitations" && <InvitationsTab ctx={ctx} />}
      {tab === "members" && <MembersTab ctx={ctx} />}
      {tab === "tasks" && <TasksTab ctx={ctx} />}
      {tab === "discussion" && <DiscussionTab ctx={ctx} />}
      {tab === "files" && <FilesTab ctx={ctx} />}
      {tab === "outcome" && <OutcomeTab ctx={ctx} />}
      {tab === "activity" && <ActivityTab ctx={ctx} />}
      {tab === "settings" && <SettingsTab ctx={ctx} />}
    </div>
  );
}
