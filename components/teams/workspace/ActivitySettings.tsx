import { query } from "@/lib/db/mysql";
import { updatePursuit } from "@/app/actions/teams";
import { PURSUIT_STATUS_LABELS, teamCan, type PursuitStatus } from "@/lib/services/team-permissions";
import { COMMON_TIME_ZONES, formatInZone, utcToZonedLocal } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { Field, SubmitButton, inputClass, EmptyState } from "@/components/teams/ui";
import { nameOf, type WorkspaceCtx } from "./types";

export async function ActivityTab({ ctx }: { ctx: WorkspaceCtx }) {
  const p = ctx.pursuit;
  const [history, activity] = await Promise.all([
    query<{ id: string; from_status: PursuitStatus | null; to_status: PursuitStatus; changed_by_member_id: string | null; note: string | null; created_at: Date }>(
      "SELECT id, from_status, to_status, changed_by_member_id, note, created_at FROM team_status_history WHERE pursuit_id = ? ORDER BY created_at DESC",
      [p.id]
    ),
    query<{ id: string; action: string; summary: string; created_at: Date }>(
      "SELECT id, action, summary, created_at FROM team_activity WHERE pursuit_id = ? ORDER BY created_at DESC LIMIT 200",
      [p.id]
    ),
  ]);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <h2 className="font-display text-base font-bold text-white">Status history</h2>
        <ol className="mt-2 flex flex-col gap-2 text-xs">
          {history.map((h) => (
            <li key={h.id} className="text-slate-300">
              <span className="text-slate-500">{formatInZone(h.created_at, p.deadline_tz)}</span> —{" "}
              {h.from_status ? `${PURSUIT_STATUS_LABELS[h.from_status] ?? h.from_status} → ` : ""}
              <span className="font-semibold text-white">{PURSUIT_STATUS_LABELS[h.to_status] ?? h.to_status}</span>
              {h.changed_by_member_id && ` by ${nameOf(ctx, h.changed_by_member_id)}`}
              {h.note && <span className="block text-slate-400">{h.note}</span>}
            </li>
          ))}
        </ol>
      </Card>
      <Card>
        <h2 className="font-display text-base font-bold text-white">Team activity</h2>
        {activity.length === 0 ? (
          <div className="mt-2"><EmptyState title="No activity yet" /></div>
        ) : (
          <ol className="mt-2 flex flex-col gap-2 text-xs">
            {activity.map((a) => (
              <li key={a.id} className="text-slate-300"><span className="text-slate-500">{formatInZone(a.created_at, p.deadline_tz)}</span> — {a.summary}</li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}

export function SettingsTab({ ctx }: { ctx: WorkspaceCtx }) {
  const p = ctx.pursuit;
  if (!teamCan(ctx.role, "edit_pursuit")) return <EmptyState title="Only team leads can change settings" />;
  const tz = p.deadline_tz || "America/Chicago";
  return (
    <Card>
      <h2 className="font-display text-lg font-bold text-white">Pursuit settings</h2>
      <form action={updatePursuit} className="mt-3 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="pursuitId" value={p.id} />
        <Field label="Title" htmlFor="s-title" className="sm:col-span-2"><input id="s-title" name="title" required minLength={3} maxLength={255} defaultValue={p.title} className={inputClass} /></Field>
        <Field label="Scope" htmlFor="s-scope" className="sm:col-span-2"><textarea id="s-scope" name="scope" rows={4} defaultValue={p.scope ?? ""} className={inputClass} /></Field>
        <Field label="Location" htmlFor="s-loc"><input id="s-loc" name="location" defaultValue={p.location ?? ""} className={inputClass} /></Field>
        <Field label="Estimated value" htmlFor="s-val"><input id="s-val" name="estimatedValue" inputMode="decimal" defaultValue={p.estimated_value ? String(Number(p.estimated_value)) : ""} className={inputClass} /></Field>
        <Field label="Currency" htmlFor="s-cur"><input id="s-cur" name="currency" maxLength={3} defaultValue={p.currency ?? "USD"} className={inputClass} /></Field>
        <Field label="Deadline time zone" htmlFor="s-tz">
          <select id="s-tz" name="deadlineTz" defaultValue={tz} className={inputClass}>
            {(COMMON_TIME_ZONES as readonly string[]).includes(tz) ? null : <option value={tz}>{tz}</option>}
            {COMMON_TIME_ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
          </select>
        </Field>
        <Field label="Deadline (local time in the zone above)" htmlFor="s-dl"><input id="s-dl" name="deadline" type="datetime-local" defaultValue={p.deadline_at ? utcToZonedLocal(p.deadline_at, tz) : ""} className={inputClass} /></Field>
        <Field label="Visibility" htmlFor="s-vis">
          <select id="s-vis" name="visibility" defaultValue={p.visibility} className={inputClass}>
            <option value="private">Private (team only)</option>
            <option value="members">Visible to EVOALLIANCE members (summary only)</option>
            <option value="public">Public summary</option>
          </select>
        </Field>
        <Field label="Deliverables" htmlFor="s-del" className="sm:col-span-2"><textarea id="s-del" name="deliverables" rows={2} defaultValue={p.deliverables ?? ""} className={inputClass} /></Field>
        <Field label="Qualifications (comma-separated)" htmlFor="s-q" className="sm:col-span-2"><textarea id="s-q" name="qualifications" rows={2} defaultValue={p.qualifications ?? ""} className={inputClass} /></Field>
        <label className="flex items-center gap-2 text-xs text-slate-200 sm:col-span-2">
          <input type="checkbox" name="recruitmentOpen" defaultChecked={!!p.recruitment_open} /> Accept requests to join (needs member or public visibility)
        </label>
        <p className="text-[11px] text-slate-400 sm:col-span-2">Even when the summary is visible, tasks, files, discussion, coverage details and financials stay private to active team members.</p>
        <div className="sm:col-span-2"><SubmitButton>Save settings</SubmitButton></div>
      </form>
    </Card>
  );
}
