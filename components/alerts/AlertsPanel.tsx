import Link from "next/link";
import { query, queryOne } from "@/lib/db/mysql";
import { markAlertsRead, setAlertEmailPreference } from "@/app/actions/alerts";
import { Card } from "@/components/ui/Card";
import { SubmitButton, inputClass } from "@/components/teams/ui";
import { formatInZone } from "@/lib/time";

/** Unread alerts for saved searches and partner needs, plus the email preference. */
export async function AlertsPanel({ memberId, returnTo, showPreference = true }: { memberId: string; returnTo: string; showPreference?: boolean }) {
  const [alerts, pref] = await Promise.all([
    query<{ id: string; source_kind: string; title: string; detail: string | null; href: string; created_at: Date }>(
      `SELECT id, source_kind, title, detail, href, created_at FROM member_alerts
       WHERE member_id = ? AND is_baseline = 0 AND read_at IS NULL ORDER BY created_at DESC LIMIT 20`,
      [memberId]
    ),
    queryOne<{ opportunity_matches: string }>("SELECT opportunity_matches FROM notification_preferences WHERE member_id = ?", [memberId]),
  ]);
  const current = pref?.opportunity_matches ?? "weekly";

  return (
    <Card id="alerts" aria-labelledby="alerts-h">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="alerts-h" className="font-display text-lg font-bold text-white">
          Alerts {alerts.length > 0 && <span className="ml-1 rounded-full bg-[#22C8E5] px-2 py-0.5 text-xs text-[#031120]">{alerts.length} new</span>}
        </h2>
        {alerts.length > 0 && (
          <form action={markAlertsRead}>
            <input type="hidden" name="returnTo" value={returnTo} />
            <SubmitButton size="sm" variant="outline">Mark all read</SubmitButton>
          </form>
        )}
      </div>
      {alerts.length === 0 ? (
        <p className="mt-2 text-xs text-slate-400">
          No new alerts. Turn on alerts for a saved search below, or for a partner need on your{" "}
          <Link className="text-[#22C8E5] underline" href="/portal/growth#need">Growth Plan</Link>. You are only alerted about matches that appear after you turn alerts on.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-white/10" data-testid="alert-list">
          {alerts.map((a) => (
            <li key={a.id} className="flex flex-col gap-1 py-2 text-xs sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="mr-2 rounded bg-white/10 px-1.5 py-0.5 text-[10px] uppercase text-slate-300">{a.source_kind === "saved_search" ? "Saved search" : "Partner need"}</span>
                <Link href={a.href} className="font-semibold text-white underline-offset-2 hover:underline">{a.title}</Link>
                {a.detail && <p className="mt-0.5 text-slate-400">{a.detail}</p>}
                <p className="text-[10px] text-slate-500">{formatInZone(a.created_at, "America/Chicago")}</p>
              </div>
              <form action={markAlertsRead}>
                <input type="hidden" name="alertId" value={a.id} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <SubmitButton size="sm" variant="outline">Mark read</SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      )}
      {showPreference && (
        <form action={setAlertEmailPreference} className="mt-3 flex flex-wrap items-end gap-2">
          <label htmlFor="alert-pref" className="text-xs text-slate-300">Alert emails</label>
          <select id="alert-pref" name="pref" defaultValue={current} className={`${inputClass} w-auto`}>
            <option value="instant">As they happen</option>
            <option value="weekly">Weekly digest</option>
            <option value="in_app_only">No email (in-app only)</option>
          </select>
          <SubmitButton size="sm" variant="outline">Save</SubmitButton>
        </form>
      )}
    </Card>
  );
}
