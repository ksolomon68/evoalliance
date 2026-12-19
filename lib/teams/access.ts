import "server-only";
import { queryOne } from "@/lib/db/mysql";
import type { CurrentMember } from "@/lib/auth/session";
import { teamCan, type TeamCapability, type TeamRole, type PursuitStatus } from "@/lib/services/team-permissions";

export type PursuitRow = {
  id: string;
  org_id: string;
  owner_member_id: string;
  kind: "opportunity" | "alliance";
  opportunity_id: string | null;
  source: string;
  title: string;
  scope: string | null;
  location: string | null;
  estimated_value: string | number | null;
  currency: string | null;
  deadline_at: Date | string | null;
  deadline_tz: string | null;
  deliverables: string | null;
  qualifications: string | null;
  visibility: "private" | "members" | "public";
  recruitment_open: number;
  status: PursuitStatus;
  proposed_amount: string | number | null;
  proposed_currency: string | null;
  submitted_at: Date | string | null;
  opportunity_changed_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

export type TeamAccess = {
  pursuit: PursuitRow;
  /** Role of the active business on this team, or null when not an active member. */
  role: TeamRole | null;
  isOwner: boolean;
};

/**
 * Loads a pursuit in the member's Alliance org together with the active
 * business's team role. Removed/left members get role null, which revokes
 * all workspace access immediately.
 */
export async function getTeamAccess(pursuitId: string, member: CurrentMember): Promise<TeamAccess | null> {
  if (!pursuitId) return null;
  const pursuit = await queryOne<PursuitRow>(
    "SELECT * FROM team_pursuits WHERE id = ? AND org_id = ?",
    [pursuitId, member.orgId]
  );
  if (!pursuit) return null;
  const tm = await queryOne<{ role: TeamRole }>(
    "SELECT role FROM team_members WHERE pursuit_id = ? AND member_id = ? AND status = 'active'",
    [pursuitId, member.id]
  );
  // Billing-only representatives see nothing of the workspace.
  const role = member.canActForBusiness ? tm?.role ?? null : null;
  return { pursuit, role, isOwner: pursuit.owner_member_id === member.id && role === "owner" };
}

export class TeamAccessError extends Error {}

/** Throws unless the active business holds `cap` on the pursuit. */
export async function requireTeamCapability(
  pursuitId: string,
  member: CurrentMember,
  cap: TeamCapability
): Promise<TeamAccess & { role: TeamRole }> {
  const access = await getTeamAccess(pursuitId, member);
  if (!access || !access.role || !teamCan(access.role, cap)) {
    throw new TeamAccessError("You do not have permission for this action on this team.");
  }
  return access as TeamAccess & { role: TeamRole };
}

/**
 * Whether a non-member may see the recruiting summary of a pursuit (never the
 * workspace). Private pursuits are visible only to their team.
 */
export function canSeeRecruitingSummary(p: PursuitRow): boolean {
  return p.recruitment_open === 1 && (p.visibility === "members" || p.visibility === "public");
}
