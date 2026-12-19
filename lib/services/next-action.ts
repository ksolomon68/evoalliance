/**
 * Chooses the dashboard's recommended actions (pure). Priority order follows
 * the brief: critical deadlines, overdue team responsibilities, invitations,
 * mandatory gaps, suitable opportunities, partner matches, growth tasks.
 */

export type ActionKind =
  | "deadline"
  | "overdue_task"
  | "invitation"
  | "application"
  | "mandatory_gap"
  | "alert"
  | "opportunity"
  | "partner_match"
  | "growth_task"
  | "setup";

const BASE: Record<ActionKind, number> = {
  deadline: 900,
  overdue_task: 800,
  invitation: 700,
  application: 650,
  mandatory_gap: 600,
  // New matches for alerts the member explicitly turned on outrank generic suggestions.
  alert: 450,
  opportunity: 400,
  partner_match: 300,
  growth_task: 200,
  setup: 100,
};

export type CandidateAction = {
  key: string; // stable, e.g. "invitation:<id>"
  kind: ActionKind;
  title: string;
  rationale: string;
  href: string;
  dueAt?: string | Date | null;
};

export type ActionState = { key: string; state: "done" | "dismissed" | "snoozed"; snoozedUntil?: string | Date | null };

export function rankActions(
  actions: CandidateAction[],
  states: ActionState[],
  now: Date = new Date()
): CandidateAction[] {
  const byKey = new Map(states.map((s) => [s.key, s]));
  return actions
    .filter((a) => {
      const st = byKey.get(a.key);
      if (!st) return true;
      if (st.state === "snoozed") {
        const until = st.snoozedUntil ? new Date(st.snoozedUntil) : null;
        return !!until && until.getTime() <= now.getTime();
      }
      return false;
    })
    .map((a) => {
      let score = BASE[a.kind];
      if (a.dueAt) {
        const days = (new Date(a.dueAt).getTime() - now.getTime()) / 86_400_000;
        if (a.kind === "deadline" && days > 7) score -= 500; // distant deadlines are not critical
        score += Math.max(-50, Math.min(50, -days)); // sooner first
      }
      return { a, score };
    })
    .sort((x, y) => y.score - x.score || x.a.key.localeCompare(y.a.key))
    .map((x) => x.a);
}
