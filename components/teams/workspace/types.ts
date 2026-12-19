import type { CurrentMember } from "@/lib/auth/session";
import type { PursuitRow } from "@/lib/teams/access";
import type { TeamRole } from "@/lib/services/team-permissions";

export type TeamMemberRow = {
  member_id: string;
  role: TeamRole;
  team_role_label: string | null;
  responsibilities: string | null;
  status: "active" | "removed" | "left";
  joined_at: Date;
  ended_at: Date | null;
  business_name: string;
  contact_name: string | null;
};

export type WorkspaceCtx = {
  pursuit: PursuitRow;
  role: TeamRole;
  member: CurrentMember;
  teamMembers: TeamMemberRow[];
  focusRequirement: string | null;
  /** Prefill for the invitation form (from Find partners). */
  inviteMemberId?: string | null;
  inviteRequirementIds?: string[];
};

export function activeMembers(ctx: WorkspaceCtx) {
  return ctx.teamMembers.filter((t) => t.status === "active");
}

export function nameOf(ctx: WorkspaceCtx, memberId: string | null | undefined): string {
  if (!memberId) return "Unassigned";
  return ctx.teamMembers.find((t) => t.member_id === memberId)?.business_name ?? "Former participant";
}
