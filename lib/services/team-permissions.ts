/**
 * Team role matrix and pursuit state rules (pure). Enforced server-side in
 * app/actions/teams.ts through requireTeamAccess(); the UI only mirrors it.
 */

export type TeamRole =
  | "owner"
  | "administrator"
  | "proposal_manager"
  | "contributor"
  | "reviewer"
  | "observer";

export type TeamCapability =
  | "view"
  | "comment"
  | "upload_file"
  | "update_assigned_task"
  | "review"
  | "claim_coverage"
  | "manage_tasks"
  | "manage_requirements"
  | "confirm_coverage"
  | "find_partners"
  | "invite"
  | "manage_members"
  | "change_status"
  | "edit_pursuit"
  | "record_outcome"
  | "export_package"
  | "approve_files"
  | "transfer_or_delete";

const MATRIX: Record<TeamRole, TeamCapability[]> = {
  owner: [
    "view", "comment", "upload_file", "update_assigned_task", "review", "claim_coverage",
    "manage_tasks", "manage_requirements", "confirm_coverage", "find_partners", "invite",
    "manage_members", "change_status", "edit_pursuit", "record_outcome", "export_package",
    "approve_files", "transfer_or_delete",
  ],
  administrator: [
    "view", "comment", "upload_file", "update_assigned_task", "review", "claim_coverage",
    "manage_tasks", "manage_requirements", "confirm_coverage", "find_partners", "invite",
    "manage_members", "change_status", "edit_pursuit", "record_outcome", "export_package",
    "approve_files",
  ],
  proposal_manager: [
    "view", "comment", "upload_file", "update_assigned_task", "review", "claim_coverage",
    "manage_tasks", "find_partners", "export_package", "approve_files",
  ],
  contributor: ["view", "comment", "upload_file", "update_assigned_task", "claim_coverage"],
  reviewer: ["view", "comment", "review", "update_assigned_task"],
  observer: ["view"],
};

export const TEAM_ROLES: TeamRole[] = [
  "owner", "administrator", "proposal_manager", "contributor", "reviewer", "observer",
];

export const TEAM_ROLE_LABELS: Record<TeamRole, string> = {
  owner: "Owner (lead business)",
  administrator: "Administrator",
  proposal_manager: "Proposal manager",
  contributor: "Contributor",
  reviewer: "Reviewer",
  observer: "Observer",
};

export function teamCan(role: TeamRole | null | undefined, cap: TeamCapability): boolean {
  if (!role) return false;
  return MATRIX[role]?.includes(cap) ?? false;
}

export function roleMatrix(): Record<TeamRole, TeamCapability[]> {
  return MATRIX;
}

export type PursuitStatus =
  | "draft"
  | "recruiting"
  | "qualification_review"
  | "active_pursuit"
  | "proposal_development"
  | "submitted"
  | "under_review"
  | "awarded"
  | "not_awarded"
  | "withdrawn"
  | "completed"
  | "archived";

export const PURSUIT_STATUS_LABELS: Record<PursuitStatus, string> = {
  draft: "Draft",
  recruiting: "Recruiting",
  qualification_review: "Qualification review",
  active_pursuit: "Active pursuit",
  proposal_development: "Proposal development",
  submitted: "Submitted",
  under_review: "Under review",
  awarded: "Awarded",
  not_awarded: "Not awarded",
  withdrawn: "Withdrawn",
  completed: "Completed",
  archived: "Archived",
};

/** Allowed transitions. An ongoing alliance may skip the bid states. */
const TRANSITIONS: Record<PursuitStatus, PursuitStatus[]> = {
  draft: ["recruiting", "qualification_review", "active_pursuit", "withdrawn", "archived"],
  recruiting: ["qualification_review", "active_pursuit", "proposal_development", "withdrawn", "archived"],
  qualification_review: ["recruiting", "active_pursuit", "proposal_development", "withdrawn"],
  active_pursuit: ["recruiting", "proposal_development", "submitted", "completed", "withdrawn"],
  proposal_development: ["active_pursuit", "submitted", "withdrawn"],
  submitted: ["under_review", "awarded", "not_awarded", "withdrawn"],
  under_review: ["awarded", "not_awarded", "withdrawn"],
  awarded: ["completed", "archived"],
  not_awarded: ["archived", "recruiting"],
  withdrawn: ["archived", "draft"],
  completed: ["archived"],
  archived: [],
};

export function canTransition(from: PursuitStatus, to: PursuitStatus, kind: "opportunity" | "alliance"): boolean {
  if (from === to) return false;
  if (kind === "alliance" && ["submitted", "under_review", "awarded", "not_awarded", "proposal_development"].includes(to)) {
    return false;
  }
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function nextStatuses(from: PursuitStatus, kind: "opportunity" | "alliance"): PursuitStatus[] {
  return (TRANSITIONS[from] ?? []).filter((t) => canTransition(from, t, kind));
}

/** Statuses in which a team accepts new invitations and applications. */
export function isRecruitable(status: PursuitStatus): boolean {
  return ["draft", "recruiting", "qualification_review", "active_pursuit", "proposal_development"].includes(status);
}

export type InvitationStatus = "draft" | "pending" | "viewed" | "accepted" | "declined" | "expired" | "withdrawn";

export function isInvitationOpen(s: InvitationStatus): boolean {
  return s === "draft" || s === "pending" || s === "viewed";
}

/** Effective status, treating an open invitation past its expiry as expired. */
export function effectiveInvitationStatus(
  s: InvitationStatus,
  expiresAt: string | Date | null | undefined,
  now: Date = new Date()
): InvitationStatus {
  if (!isInvitationOpen(s) || s === "draft" || !expiresAt) return s;
  const d = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  return d.getTime() < now.getTime() ? "expired" : s;
}
