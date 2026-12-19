import { query } from "@/lib/db/mysql";
import { addComment } from "@/app/actions/team-workspace";
import { teamCan } from "@/lib/services/team-permissions";
import { formatInZone } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { SubmitButton, inputClass, EmptyState } from "@/components/teams/ui";
import type { WorkspaceCtx } from "./types";

export async function DiscussionTab({ ctx }: { ctx: WorkspaceCtx }) {
  const p = ctx.pursuit;
  const comments = await query<{ id: string; author_name: string | null; body: string; created_at: Date }>(
    "SELECT id, author_name, body, created_at FROM team_comments WHERE pursuit_id = ? AND task_id IS NULL ORDER BY created_at DESC LIMIT 200",
    [p.id]
  );
  return (
    <div className="flex flex-col gap-4">
      {teamCan(ctx.role, "comment") && (
        <Card>
          <form action={addComment} className="flex flex-col gap-2">
            <input type="hidden" name="pursuitId" value={p.id} />
            <label htmlFor="disc-body" className="text-xs font-semibold text-slate-200">Message to the team</label>
            <textarea id="disc-body" name="body" rows={3} required maxLength={4000} className={inputClass} />
            <p className="text-[11px] text-slate-400">Visible to every active team member. Do not post confidential pricing here; upload it as a confidential file instead.</p>
            <div><SubmitButton>Post</SubmitButton></div>
          </form>
        </Card>
      )}
      {comments.length === 0 ? (
        <EmptyState title="No messages yet" />
      ) : (
        <ul className="flex flex-col gap-2">
          {comments.map((c) => (
            <li key={c.id} className="rounded-lg border border-white/10 p-3">
              <p className="text-[11px] text-slate-400">{c.author_name} · {formatInZone(c.created_at, p.deadline_tz)}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-200">{c.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
