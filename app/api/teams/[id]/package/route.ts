import { NextResponse } from "next/server";
import { query } from "@/lib/db/mysql";
import { getCurrentMember } from "@/lib/auth/session";
import { getTeamAccess } from "@/lib/teams/access";
import { teamCan } from "@/lib/services/team-permissions";
import { loadPursuitCoverage } from "@/lib/teams/data";
import { formatInZone } from "@/lib/time";

/**
 * Exportable proposal package (Markdown). Includes approved proposal sections,
 * the team roster, coverage and the list of files flagged for the package.
 * Confidential pricing files (uploader_only) are never included.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const member = await getCurrentMember();
  if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const access = await getTeamAccess(id, member);
  if (!access || !teamCan(access.role, "export_package")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const p = access.pursuit;
  const [team, sections, files, cov] = await Promise.all([
    query<{ business_name: string; role: string; team_role_label: string | null }>(
      `SELECT mb.business_name, tm.role, tm.team_role_label FROM team_members tm INNER JOIN members mb ON mb.id = tm.member_id
       WHERE tm.pursuit_id = ? AND tm.status = 'active' ORDER BY tm.role = 'owner' DESC, mb.business_name`, [id]),
    query<{ title: string; description: string | null; status: string; review_status: string; business_name: string | null }>(
      `SELECT t.title, t.description, t.status, t.review_status, mb.business_name FROM team_tasks t
       LEFT JOIN members mb ON mb.id = t.assignee_member_id WHERE t.pursuit_id = ? AND t.kind = 'proposal_section' ORDER BY t.created_at`, [id]),
    query<{ title: string; version: number; file_name: string; approval_status: string }>(
      `SELECT f.title, f.version, f.file_name, f.approval_status FROM team_files f
       WHERE f.pursuit_id = ? AND f.include_in_package = 1 AND f.visibility <> 'uploader_only'
         AND f.version = (SELECT MAX(version) FROM team_files g WHERE g.logical_key = f.logical_key)`, [id]),
    loadPursuitCoverage(id, p.owner_member_id),
  ]);
  const lines: string[] = [
    `# Proposal package: ${p.title}`,
    "",
    `Generated ${new Date().toISOString()} by ${member.businessName}. Status: ${p.status}.`,
    p.deadline_at ? `Deadline: ${formatInZone(p.deadline_at, p.deadline_tz)}` : "",
    "",
    "> Team participation does not create an agreement or establish procurement eligibility. Coverage is a planning aid. Items flagged for professional review must be checked before submission. Nothing in this package has been submitted by EVOALLIANCE.",
    "",
    "## Team",
    ...team.map((t) => `- ${t.business_name}: ${t.team_role_label ?? t.role}`),
    "",
    `## Coverage: ${cov.summary.label}`,
    ...cov.summary.requirements.map((r) => `- [${r.state}] ${r.label} (${r.importance}, weight ${r.weight})`),
    "",
    "## Proposal sections",
    ...sections.flatMap((s) => [
      `### ${s.title}`,
      `Owner: ${s.business_name ?? "unassigned"} · Status: ${s.status} · Review: ${s.review_status}`,
      "",
      s.description ?? "",
      "",
    ]),
    "## Attachments flagged for the package (latest versions)",
    ...(files.length ? files.map((f) => `- ${f.title} (v${f.version}, ${f.file_name}, approval: ${f.approval_status})`) : ["- none"]),
    "",
  ];
  const slug = p.title.replace(/[^a-z0-9]+/gi, "-").slice(0, 60);
  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="proposal-package-${slug}.md"`,
    },
  });
}
