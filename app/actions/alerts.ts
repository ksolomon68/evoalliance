"use server";

import { requireMember } from "@/lib/auth/session";
import { execute, queryOne } from "@/lib/db/mysql";
import { UserError, runAndReturn, safeReturn, str } from "@/lib/teams/action-helpers";
import { baselineSource } from "@/lib/alerts/run";

/** Mark one alert, or all of the business's alerts, as read. */
export async function markAlertsRead(formData: FormData) {
  await runAndReturn(safeReturn(formData.get("returnTo"), "/portal/opportunities#alerts"), async () => {
    const m = await requireMember();
    const id = str(formData, "alertId", 36);
    if (id) await execute("UPDATE member_alerts SET read_at = NOW() WHERE id = ? AND member_id = ? AND read_at IS NULL", [id, m.id]);
    else await execute("UPDATE member_alerts SET read_at = NOW() WHERE member_id = ? AND is_baseline = 0 AND read_at IS NULL", [m.id]);
    return id ? "Marked as read." : "All alerts marked as read.";
  });
}

/** How often alert emails are sent: instant, weekly digest, or in-app only. */
export async function setAlertEmailPreference(formData: FormData) {
  await runAndReturn("/portal/opportunities#alerts", async () => {
    const m = await requireMember();
    const pref = str(formData, "pref");
    if (!["instant", "weekly", "in_app_only"].includes(pref)) throw new UserError("Choose how often to receive alert emails.");
    await execute(
      `INSERT INTO notification_preferences (member_id, org_id, opportunity_matches) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE opportunity_matches = VALUES(opportunity_matches)`,
      [m.id, m.orgId, pref]
    );
    return pref === "in_app_only" ? "Alerts will only appear here; no emails." : `Alert emails: ${pref === "instant" ? "as they happen" : "weekly digest"}.`;
  });
}

/** Turn alerts on or off for a saved search. Turning on records what already matches, so only new listings alert. */
export async function toggleSearchAlerts(formData: FormData) {
  await runAndReturn("/portal/opportunities#alerts", async () => {
    const m = await requireMember();
    const id = str(formData, "searchId", 36);
    const on = str(formData, "on") === "1";
    const s = await queryOne("SELECT id FROM saved_searches WHERE id = ? AND member_id = ?", [id, m.id]);
    if (!s) throw new UserError("Saved search not found.");
    await execute("UPDATE saved_searches SET alerts_opt_in = ? WHERE id = ?", [on ? 1 : 0, id]);
    if (on) await baselineSource("saved_search", id);
    return on ? "Alerts on. You will be told about new matching listings." : "Alerts off for this search.";
  });
}
