import "server-only";
import type { TeamRole } from "@/lib/services/team-permissions";

export type TeamFileVisibility = "team" | "managers" | "uploader_only";

/** Document-level permission for team workspace files. */
export function canReadTeamFile(
  file: { visibility: TeamFileVisibility; uploaded_by_member_id: string },
  viewer: { memberId: string; role: TeamRole | null }
): boolean {
  if (!viewer.role) return false; // not an active team member (incl. removed)
  if (file.visibility === "uploader_only") return file.uploaded_by_member_id === viewer.memberId;
  if (file.visibility === "managers") {
    return ["owner", "administrator", "proposal_manager"].includes(viewer.role) || file.uploaded_by_member_id === viewer.memberId;
  }
  return true;
}
