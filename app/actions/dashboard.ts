"use server";

import { requireMember } from "@/lib/auth/session";
import { execute } from "@/lib/db/mysql";
import { UserError, runAndReturn, str } from "@/lib/teams/action-helpers";

/** Dismiss, snooze or complete a dashboard recommendation for the active business. */
export async function setActionState(formData: FormData) {
  await runAndReturn("/portal", async () => {
    const m = await requireMember();
    const key = str(formData, "actionKey", 160);
    if (!/^[a-z_]+:[A-Za-z0-9_-]{1,80}$/.test(key)) throw new UserError("Unknown recommendation.");
    const op = str(formData, "op");
    if (!["done", "dismissed", "snoozed"].includes(op)) throw new UserError("Unknown choice.");
    const days = Math.max(1, Math.min(30, Number(str(formData, "days")) || 3));
    await execute(
      `INSERT INTO dashboard_action_state (member_id, action_key, state, snoozed_until) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE state = VALUES(state), snoozed_until = VALUES(snoozed_until)`,
      [m.id, key, op, op === "snoozed" ? new Date(Date.now() + days * 86_400_000) : null]
    );
    return op === "snoozed" ? `Snoozed for ${days} day(s).` : op === "dismissed" ? "Dismissed. Here is the next recommendation." : "Marked done.";
  });
}
