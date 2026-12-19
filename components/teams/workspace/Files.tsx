import { query } from "@/lib/db/mysql";
import { uploadTeamFile, decideTeamFile } from "@/app/actions/team-workspace";
import { teamCan } from "@/lib/services/team-permissions";
import { canReadTeamFile, type TeamFileVisibility } from "@/lib/teams/files";
import { formatInZone } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { Field, SubmitButton, inputClass, EmptyState, StatePill } from "@/components/teams/ui";
import { nameOf, type WorkspaceCtx } from "./types";

type FileRow = {
  id: string;
  logical_key: string;
  version: number;
  title: string;
  file_name: string;
  file_size: number | null;
  visibility: TeamFileVisibility;
  is_confidential_pricing: number;
  include_in_package: number;
  approval_status: "none" | "approved" | "rejected";
  uploaded_by_member_id: string;
  created_at: Date;
};

const VIS_LABEL: Record<TeamFileVisibility, string> = {
  team: "Whole team",
  managers: "Team leads only",
  uploader_only: "Your business only",
};

export async function FilesTab({ ctx }: { ctx: WorkspaceCtx }) {
  const p = ctx.pursuit;
  const rows = await query<FileRow>(
    `SELECT id, logical_key, version, title, file_name, file_size, visibility, is_confidential_pricing, include_in_package,
            approval_status, uploaded_by_member_id, created_at
     FROM team_files WHERE pursuit_id = ? ORDER BY created_at DESC`,
    [p.id]
  );
  // Permission filter is applied server-side before rendering.
  const visible = rows.filter((f) => canReadTeamFile(f, { memberId: ctx.member.id, role: ctx.role }));
  const groups = new Map<string, FileRow[]>();
  for (const f of visible) groups.set(f.logical_key, [...(groups.get(f.logical_key) ?? []), f]);
  const canApprove = teamCan(ctx.role, "approve_files");
  const canUpload = teamCan(ctx.role, "upload_file");

  return (
    <div className="flex flex-col gap-6">
      {canUpload && (
        <Card>
          <h2 className="font-display text-lg font-bold text-white">Upload a file</h2>
          <form action={uploadTeamFile} encType="multipart/form-data" className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="pursuitId" value={p.id} />
            <Field label="File (max 10 MB)" htmlFor="f-file"><input id="f-file" name="file" type="file" required className="text-xs text-slate-200" /></Field>
            <Field label="Title" htmlFor="f-title"><input id="f-title" name="title" maxLength={255} className={inputClass} /></Field>
            <Field label="Who can see it" htmlFor="f-vis">
              <select id="f-vis" name="visibility" className={inputClass}>
                <option value="team">Whole team</option><option value="managers">Team leads only</option><option value="uploader_only">My business only</option>
              </select>
            </Field>
            <Field label="New version of" htmlFor="f-replaces">
              <select id="f-replaces" name="replacesKey" className={inputClass}>
                <option value="">— New file —</option>
                {[...groups.entries()].map(([k, v]) => <option key={k} value={k}>{v[0].title} (v{v[0].version})</option>)}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" name="confidentialPricing" /> Confidential pricing (always visible to my business only)</label>
            <label className="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" name="includeInPackage" /> Include in proposal package</label>
            <div className="sm:col-span-2"><SubmitButton pendingLabel="Uploading…">Upload</SubmitButton></div>
          </form>
        </Card>
      )}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-white">Files</h2>
          {teamCan(ctx.role, "export_package") && (
            <a href={`/api/teams/${p.id}/package`} className="rounded-lg border border-white/25 px-3 py-1.5 text-xs font-semibold text-white hover:border-[#22C8E5] focus:outline-none focus:ring-2 focus:ring-[#22C8E5]">
              Export proposal package
            </a>
          )}
        </div>
        {groups.size === 0 ? (
          <div className="mt-3"><EmptyState title="No files you can see yet" /></div>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {[...groups.entries()].map(([key, versions]) => {
              const latest = versions[0];
              return (
                <li key={key} className="rounded-lg border border-white/10 p-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <a href={`/api/teams/files/${latest.id}`} className="text-sm font-semibold text-[#22C8E5] underline">{latest.title}</a>
                    <span className="text-slate-400">v{latest.version}</span>
                    <StatePill state={latest.visibility === "team" ? "potential" : "unknown"}>{VIS_LABEL[latest.visibility]}</StatePill>
                    {latest.is_confidential_pricing ? <StatePill state="missing">Confidential pricing</StatePill> : null}
                    {latest.approval_status !== "none" && <StatePill state={latest.approval_status === "approved" ? "confirmed" : "missing"}>{latest.approval_status}</StatePill>}
                    {latest.include_in_package ? <StatePill state="confirmed">In package</StatePill> : null}
                  </div>
                  <p className="mt-1 text-slate-400">Uploaded by {nameOf(ctx, latest.uploaded_by_member_id)} · {formatInZone(latest.created_at, p.deadline_tz)}</p>
                  {versions.length > 1 && (
                    <p className="mt-1 text-slate-400">Earlier versions: {versions.slice(1).map((v) => (
                      <a key={v.id} href={`/api/teams/files/${v.id}`} className="mr-2 text-[#22C8E5] underline">v{v.version}</a>
                    ))}</p>
                  )}
                  {canApprove && latest.visibility !== "uploader_only" && (
                    <form action={decideTeamFile} className="mt-2 flex flex-wrap gap-2">
                      <input type="hidden" name="pursuitId" value={p.id} />
                      <input type="hidden" name="fileId" value={latest.id} />
                      <SubmitButton size="sm" variant="outline" name="decision" value="approve">Approve</SubmitButton>
                      <SubmitButton size="sm" variant="danger" name="decision" value="reject">Reject</SubmitButton>
                      <SubmitButton size="sm" variant="outline" name="decision" value="package">{latest.include_in_package ? "Remove from package" : "Add to package"}</SubmitButton>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
